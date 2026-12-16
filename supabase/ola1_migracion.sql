-- ============================================================================
-- PERFUMART WEB — OLA 1: MIGRACIÓN SQL SEGURA (IDEMPOTENTE Y NO DESTRUCTIVA)
-- Incluye:
--   1. Columna motivo_descarte y estado 'DESCARTADO' en public.lotes_produccion
--   2. Nuevo RPC public.descartar_lote_produccion(BIGINT, TEXT)
--   3. Actualización de RPC public.registrar_lote_produccion con p_estado_inicial
--   4. Endurecimiento de public.avanzar_estado_lote frente a lotes descartados
--   5. Sincronización de permisos (REVOKE handle_new_user y RPCs)
-- Ejecutar completo en Supabase SQL Editor.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. COLUMNA motivo_descarte Y CHECK DE estado EN public.lotes_produccion
-- ----------------------------------------------------------------------------

ALTER TABLE public.lotes_produccion
    ADD COLUMN IF NOT EXISTS motivo_descarte TEXT;

DO $$
DECLARE
    v_conname TEXT;
BEGIN
    -- Eliminar dinámicamente cualquier constraint CHECK previo sobre la columna estado
    FOR v_conname IN
        SELECT c.conname
        FROM pg_constraint c
        JOIN pg_class t ON t.oid = c.conrelid
        JOIN pg_namespace n ON n.oid = t.relnamespace
        WHERE n.nspname = 'public'
          AND t.relname = 'lotes_produccion'
          AND c.contype = 'c'
          AND pg_get_constraintdef(c.oid) ILIKE '%estado%'
    LOOP
        EXECUTE format('ALTER TABLE public.lotes_produccion DROP CONSTRAINT %I', v_conname);
    END LOOP;

    ALTER TABLE public.lotes_produccion
        ADD CONSTRAINT chk_lotes_produccion_estado
        CHECK (estado IN ('MACERACION', 'MADURADO', 'EMBOTELLADO', 'DESCARTADO'));

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'chk_lotes_motivo_descarte_len'
    ) THEN
        ALTER TABLE public.lotes_produccion
            ADD CONSTRAINT chk_lotes_motivo_descarte_len
            CHECK (motivo_descarte IS NULL OR char_length(motivo_descarte) <= 300);
    END IF;
END;
$$;

-- ----------------------------------------------------------------------------
-- 2. NUEVO RPC: public.descartar_lote_produccion
--    No devuelve stock al inventario (materia prima ya consumida en la mezcla).
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.descartar_lote_produccion(
    p_id_lote BIGINT,
    p_motivo TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
    v_user_id UUID := auth.uid();
    v_estado_anterior TEXT;
    v_motivo_limpio TEXT := NULLIF(trim(COALESCE(p_motivo, '')), '');
BEGIN
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'No autenticado';
    END IF;

    IF p_id_lote IS NULL OR p_id_lote <= 0 THEN
        RAISE EXCEPTION 'Lote inválido';
    END IF;

    IF v_motivo_limpio IS NOT NULL AND char_length(v_motivo_limpio) > 300 THEN
        RAISE EXCEPTION 'El motivo de descarte no puede superar los 300 caracteres';
    END IF;

    SELECT estado
    INTO v_estado_anterior
    FROM public.lotes_produccion
    WHERE id = p_id_lote
      AND user_id = v_user_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Lote no encontrado';
    END IF;

    IF v_estado_anterior = 'EMBOTELLADO' THEN
        RAISE EXCEPTION 'Este lote ya fue embotellado y no puede descartarse';
    END IF;

    IF v_estado_anterior = 'DESCARTADO' THEN
        RAISE EXCEPTION 'Este lote ya se encuentra descartado';
    END IF;

    IF v_estado_anterior NOT IN ('MACERACION', 'MADURADO') THEN
        RAISE EXCEPTION 'Transición de estado inválida';
    END IF;

    UPDATE public.lotes_produccion
    SET estado = 'DESCARTADO',
        motivo_descarte = v_motivo_limpio
    WHERE id = p_id_lote
      AND user_id = v_user_id;

    RETURN jsonb_build_object(
        'ok', true,
        'estado', 'DESCARTADO',
        'motivo_descarte', v_motivo_limpio
    );
END;
$$;

-- ----------------------------------------------------------------------------
-- 3. ACTUALIZAR RPC: public.registrar_lote_produccion
--    Dropping firma anterior para evitar sobrecarga en PostgreSQL.
--    Agrega p_estado_inicial ('MACERACION' | 'EMBOTELLADO') y acredita Acorde
--    al inventario en la misma transacción si nace EMBOTELLADO.
-- ----------------------------------------------------------------------------

DROP FUNCTION IF EXISTS public.registrar_lote_produccion(
    BIGINT, TEXT, INTEGER, NUMERIC, NUMERIC, BIGINT, BOOLEAN, JSONB
);

CREATE OR REPLACE FUNCTION public.registrar_lote_produccion(
    p_id_formula BIGINT,
    p_codigo_lote TEXT,
    p_unidades INTEGER,
    p_volumen_total NUMERIC,
    p_concentracion_pct NUMERIC,
    p_id_solvente BIGINT,
    p_es_acorde BOOLEAN,
    p_insumos JSONB,
    p_estado_inicial TEXT DEFAULT 'MACERACION'
)
RETURNS BIGINT
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
    v_user_id UUID := auth.uid();
    v_id_lote BIGINT;
    v_rec RECORD;
    v_mp_nombre TEXT;
    v_mp_stock NUMERIC;
    v_codigo_limpio TEXT := trim(COALESCE(p_codigo_lote, ''));
    v_estado_inicial TEXT := upper(trim(COALESCE(p_estado_inicial, 'MACERACION')));
    v_nombre_formula TEXT;
    v_tipo_formula TEXT;
    v_nombre_familia TEXT;
    v_pct_s NUMERIC;
    v_pct_c NUMERIC;
    v_pct_f NUMERIC;
    v_estrato_dominante TEXT;
    v_id_tipo_acorde BIGINT;
    v_id_mp_existente BIGINT;
BEGIN
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'No autenticado';
    END IF;

    IF length(v_codigo_limpio) < 3 OR length(v_codigo_limpio) > 60 THEN
        RAISE EXCEPTION 'Código de lote inválido';
    END IF;

    IF p_unidades IS NULL OR p_unidades <= 0 OR p_unidades > 100000 THEN
        RAISE EXCEPTION 'Cantidad de unidades inválida';
    END IF;

    IF p_volumen_total IS NULL OR p_volumen_total <= 0 OR p_volumen_total > 10000000 THEN
        RAISE EXCEPTION 'Volumen total inválido';
    END IF;

    IF p_concentracion_pct IS NULL OR p_concentracion_pct <= 0 OR p_concentracion_pct > 100 THEN
        RAISE EXCEPTION 'Porcentaje de concentración inválido';
    END IF;

    IF v_estado_inicial NOT IN ('MACERACION', 'EMBOTELLADO') THEN
        RAISE EXCEPTION 'Estado inicial de lote inválido';
    END IF;

    SELECT
        f.nombre,
        f.tipo,
        COALESCE(fam.nombre, 'Ámbares'),
        f.pct_notas_salida,
        f.pct_notas_corazon,
        f.pct_notas_fondo
    INTO
        v_nombre_formula,
        v_tipo_formula,
        v_nombre_familia,
        v_pct_s,
        v_pct_c,
        v_pct_f
    FROM public.formulas f
    LEFT JOIN public.familias_olfativas fam ON f.id_familia = fam.id
    WHERE f.id = p_id_formula
      AND f.user_id = v_user_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Fórmula no encontrada o sin permisos';
    END IF;

    IF p_id_solvente IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM public.materias_primas
        WHERE id = p_id_solvente AND user_id = v_user_id
    ) THEN
        RAISE EXCEPTION 'Solvente no encontrado o sin permisos';
    END IF;

    IF p_insumos IS NULL OR jsonb_typeof(p_insumos) <> 'array'
       OR jsonb_array_length(p_insumos) = 0 OR jsonb_array_length(p_insumos) > 200 THEN
        RAISE EXCEPTION 'Lista de insumos inválida';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM jsonb_array_elements(p_insumos) AS elem
        WHERE (elem->>'id_materia_prima') IS NULL
           OR (elem->>'cantidad_requerida') IS NULL
           OR (elem->>'id_materia_prima')::BIGINT <= 0
           OR (elem->>'cantidad_requerida')::NUMERIC <= 0
           OR (elem->>'cantidad_requerida')::NUMERIC > 10000000
    ) THEN
        RAISE EXCEPTION 'Todos los insumos deben tener ID válido y cantidad mayor a 0';
    END IF;

    -- 1. Validar stock disponible consolidando duplicados y bloqueando en orden determinístico
    FOR v_rec IN
        SELECT
            (elem->>'id_materia_prima')::BIGINT AS mp_id,
            SUM((elem->>'cantidad_requerida')::NUMERIC) AS total_req
        FROM jsonb_array_elements(p_insumos) AS elem
        GROUP BY (elem->>'id_materia_prima')::BIGINT
        ORDER BY (elem->>'id_materia_prima')::BIGINT
    LOOP
        SELECT nombre, stock_actual
        INTO v_mp_nombre, v_mp_stock
        FROM public.materias_primas
        WHERE id = v_rec.mp_id AND user_id = v_user_id
        FOR UPDATE;

        IF NOT FOUND THEN
            RAISE EXCEPTION 'Materia prima no encontrada (ID: %)', v_rec.mp_id;
        END IF;

        IF v_mp_stock < v_rec.total_req THEN
            RAISE EXCEPTION 'Stock insuficiente para: % (Disponible: % g, Requerido: % g)',
                v_mp_nombre, round(v_mp_stock, 2), round(v_rec.total_req, 2);
        END IF;
    END LOOP;

    -- 2. Crear registro de lote en el estado inicial solicitado ('MACERACION' o 'EMBOTELLADO')
    INSERT INTO public.lotes_produccion (
        user_id, codigo_lote, id_formula, es_acorde,
        concentracion_pct, id_solvente, unidades_producidas,
        volumen_total_ml, estado
    )
    VALUES (
        v_user_id, v_codigo_limpio, p_id_formula, COALESCE(p_es_acorde, FALSE),
        p_concentracion_pct, p_id_solvente, p_unidades,
        p_volumen_total, v_estado_inicial
    )
    RETURNING id INTO v_id_lote;

    -- 3. Registrar desglose consolidado y descontar gramos en materias_primas
    FOR v_rec IN
        SELECT
            (elem->>'id_materia_prima')::BIGINT AS mp_id,
            SUM((elem->>'cantidad_requerida')::NUMERIC) AS total_req,
            COALESCE(NULLIF(left(trim(elem->>'unidad_medida'), 16), ''), 'g') AS unidad
        FROM jsonb_array_elements(p_insumos) AS elem
        GROUP BY (elem->>'id_materia_prima')::BIGINT,
                 COALESCE(NULLIF(left(trim(elem->>'unidad_medida'), 16), ''), 'g')
        ORDER BY (elem->>'id_materia_prima')::BIGINT
    LOOP
        INSERT INTO public.lote_detalle_insumos (
            id_lote, id_materia_prima, cantidad_descontada, unidad_medida
        )
        VALUES (v_id_lote, v_rec.mp_id, v_rec.total_req, v_rec.unidad);

        UPDATE public.materias_primas
        SET stock_actual = stock_actual - v_rec.total_req
        WHERE id = v_rec.mp_id AND user_id = v_user_id;
    END LOOP;

    -- 4. Si nace EMBOTELLADO y es un Acorde, acreditarlo al inventario en la misma transacción
    IF v_estado_inicial = 'EMBOTELLADO'
       AND (COALESCE(p_es_acorde, FALSE) = TRUE OR v_tipo_formula = 'ACORDE')
    THEN
        IF v_pct_f >= v_pct_c AND v_pct_f >= v_pct_s THEN
            v_estrato_dominante := 'FONDO';
        ELSIF v_pct_c >= v_pct_s THEN
            v_estrato_dominante := 'CORAZON';
        ELSE
            v_estrato_dominante := 'SALIDA';
        END IF;

        SELECT id INTO v_id_tipo_acorde
        FROM public.tipos_materia_prima
        WHERE nombre = 'Acorde'
        LIMIT 1;

        IF v_id_tipo_acorde IS NULL THEN
            RAISE EXCEPTION 'Catálogo incompleto: falta el tipo Acorde';
        END IF;

        SELECT id INTO v_id_mp_existente
        FROM public.materias_primas
        WHERE user_id = v_user_id
          AND lower(trim(nombre)) = lower(trim(v_nombre_formula))
        LIMIT 1;

        IF v_id_mp_existente IS NOT NULL THEN
            UPDATE public.materias_primas
            SET stock_actual = stock_actual + p_volumen_total
            WHERE id = v_id_mp_existente AND user_id = v_user_id;
        ELSE
            INSERT INTO public.materias_primas (
                user_id, nombre, id_tipo, pureza_concentracion, unidad_medida,
                stock_actual, stock_minimo, numero_lote_proveedor,
                tipo_materia_prima, familia_olfativa, estrato_piramide
            )
            VALUES (
                v_user_id, trim(v_nombre_formula), v_id_tipo_acorde, 100.0, 'g',
                p_volumen_total, 5.0, v_codigo_limpio,
                'Acorde', v_nombre_familia, v_estrato_dominante
            );
        END IF;
    END IF;

    RETURN v_id_lote;
END;
$$;

-- ----------------------------------------------------------------------------
-- 4. ENDURECER RPC: public.avanzar_estado_lote (impedir avanzar lotes DESCARTADO)
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.avanzar_estado_lote(
    p_id_lote BIGINT,
    p_nuevo_estado TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
    v_user_id UUID := auth.uid();
    v_estado_anterior TEXT;
    v_codigo_lote TEXT;
    v_volumen NUMERIC;
    v_es_acorde BOOLEAN;
    v_nombre_formula TEXT;
    v_tipo_formula TEXT;
    v_nombre_familia TEXT;
    v_pct_s NUMERIC;
    v_pct_c NUMERIC;
    v_pct_f NUMERIC;
    v_estrato_dominante TEXT;
    v_id_tipo_acorde BIGINT;
    v_id_mp_existente BIGINT;
    v_acorde_incorporado BOOLEAN := FALSE;
BEGIN
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'No autenticado';
    END IF;

    IF p_id_lote IS NULL OR p_id_lote <= 0 THEN
        RAISE EXCEPTION 'Lote inválido';
    END IF;

    IF p_nuevo_estado NOT IN ('MADURADO', 'EMBOTELLADO') THEN
        RAISE EXCEPTION 'Transición de estado inválida';
    END IF;

    SELECT
        lp.estado,
        lp.codigo_lote,
        lp.volumen_total_ml,
        lp.es_acorde,
        f.nombre,
        f.tipo,
        COALESCE(fam.nombre, 'Ámbares'),
        f.pct_notas_salida,
        f.pct_notas_corazon,
        f.pct_notas_fondo
    INTO
        v_estado_anterior,
        v_codigo_lote,
        v_volumen,
        v_es_acorde,
        v_nombre_formula,
        v_tipo_formula,
        v_nombre_familia,
        v_pct_s,
        v_pct_c,
        v_pct_f
    FROM public.lotes_produccion lp
    JOIN public.formulas f ON lp.id_formula = f.id AND f.user_id = v_user_id
    LEFT JOIN public.familias_olfativas fam ON f.id_familia = fam.id
    WHERE lp.id = p_id_lote
      AND lp.user_id = v_user_id
    FOR UPDATE OF lp;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Lote no encontrado';
    END IF;

    IF v_estado_anterior = 'EMBOTELLADO' THEN
        RAISE EXCEPTION 'Este lote ya fue embotellado y no puede modificarse';
    END IF;

    IF v_estado_anterior = 'DESCARTADO' THEN
        RAISE EXCEPTION 'Este lote fue descartado y no puede modificarse';
    END IF;

    IF v_estado_anterior = 'MADURADO' AND p_nuevo_estado <> 'EMBOTELLADO' THEN
        RAISE EXCEPTION 'Transición de estado inválida';
    END IF;

    UPDATE public.lotes_produccion
    SET estado = p_nuevo_estado
    WHERE id = p_id_lote AND user_id = v_user_id;

    -- Si pasa a EMBOTELLADO y es un Acorde, incorporarlo al Inventario
    IF p_nuevo_estado = 'EMBOTELLADO'
       AND (v_es_acorde = TRUE OR v_tipo_formula = 'ACORDE')
    THEN
        IF v_pct_f >= v_pct_c AND v_pct_f >= v_pct_s THEN
            v_estrato_dominante := 'FONDO';
        ELSIF v_pct_c >= v_pct_s THEN
            v_estrato_dominante := 'CORAZON';
        ELSE
            v_estrato_dominante := 'SALIDA';
        END IF;

        SELECT id INTO v_id_tipo_acorde
        FROM public.tipos_materia_prima
        WHERE nombre = 'Acorde'
        LIMIT 1;

        IF v_id_tipo_acorde IS NULL THEN
            RAISE EXCEPTION 'Catálogo incompleto: falta el tipo Acorde';
        END IF;

        SELECT id INTO v_id_mp_existente
        FROM public.materias_primas
        WHERE user_id = v_user_id
          AND lower(trim(nombre)) = lower(trim(v_nombre_formula))
        LIMIT 1;

        IF v_id_mp_existente IS NOT NULL THEN
            UPDATE public.materias_primas
            SET stock_actual = stock_actual + v_volumen
            WHERE id = v_id_mp_existente AND user_id = v_user_id;
        ELSE
            INSERT INTO public.materias_primas (
                user_id, nombre, id_tipo, pureza_concentracion, unidad_medida,
                stock_actual, stock_minimo, numero_lote_proveedor,
                tipo_materia_prima, familia_olfativa, estrato_piramide
            )
            VALUES (
                v_user_id, trim(v_nombre_formula), v_id_tipo_acorde, 100.0, 'g',
                v_volumen, 5.0, v_codigo_lote,
                'Acorde', v_nombre_familia, v_estrato_dominante
            );
        END IF;

        v_acorde_incorporado := TRUE;
    END IF;

    RETURN jsonb_build_object(
        'ok', true,
        'estado', p_nuevo_estado,
        'acorde_incorporado', v_acorde_incorporado
    );
END;
$$;

-- ----------------------------------------------------------------------------
-- 5. PERMISOS Y SECURITY ADVISOR
-- ----------------------------------------------------------------------------

REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;

REVOKE ALL ON FUNCTION public.descartar_lote_produccion(BIGINT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.descartar_lote_produccion(BIGINT, TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.registrar_lote_produccion(
    BIGINT, TEXT, INTEGER, NUMERIC, NUMERIC, BIGINT, BOOLEAN, JSONB, TEXT
) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.registrar_lote_produccion(
    BIGINT, TEXT, INTEGER, NUMERIC, NUMERIC, BIGINT, BOOLEAN, JSONB, TEXT
) TO authenticated;

REVOKE ALL ON FUNCTION public.avanzar_estado_lote(BIGINT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.avanzar_estado_lote(BIGINT, TEXT) TO authenticated;
