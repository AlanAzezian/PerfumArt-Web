-- ============================================================================
-- PERFUMART WEB — HARDENING DE SEGURIDAD RLS, TRIGGERS Y RPCs (SIN PERDER DATOS)
-- Script idempotente y no destructivo.
-- Ejecutar completo en Supabase SQL Editor.
-- ============================================================================

-- 1. Fijar search_path en set_updated_at()
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$;

-- 2. Bloquear invocación pública de la función SECURITY DEFINER de seeding
--    (El trigger handle_new_user() sigue funcionando porque corre como propietario postgres)
REVOKE ALL ON FUNCTION public.seed_materias_primas_usuario(UUID) FROM PUBLIC, anon, authenticated;

-- 3. Proteger perfiles_usuario contra auto-escalamiento de rol, cambio de email o borrado
CREATE OR REPLACE FUNCTION public.proteger_campos_perfil()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
    IF auth.uid() IS NOT NULL THEN
        IF NEW.rol IS DISTINCT FROM OLD.rol THEN
            RAISE EXCEPTION 'No tenés permisos para modificar el rol de la cuenta';
        END IF;
        IF NEW.email IS DISTINCT FROM OLD.email THEN
            RAISE EXCEPTION 'El correo electrónico solo puede modificarse desde autenticación';
        END IF;
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_perfiles_proteger_campos ON public.perfiles_usuario;
CREATE TRIGGER trg_perfiles_proteger_campos
    BEFORE UPDATE ON public.perfiles_usuario
    FOR EACH ROW EXECUTE FUNCTION public.proteger_campos_perfil();

DROP POLICY IF EXISTS "perfiles_own_all" ON public.perfiles_usuario;
DROP POLICY IF EXISTS "perfiles_own_select" ON public.perfiles_usuario;
DROP POLICY IF EXISTS "perfiles_own_update" ON public.perfiles_usuario;

CREATE POLICY "perfiles_own_select" ON public.perfiles_usuario
    FOR SELECT TO authenticated
    USING (auth.uid() = id);

CREATE POLICY "perfiles_own_update" ON public.perfiles_usuario
    FOR UPDATE TO authenticated
    USING (auth.uid() = id)
    WITH CHECK (auth.uid() = id);

-- 4. Endurecer políticas RLS cross-tenant en claves foráneas
DROP POLICY IF EXISTS "formula_detalle_own_all" ON public.formula_detalle;
CREATE POLICY "formula_detalle_own_all" ON public.formula_detalle
    FOR ALL TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM public.formulas f
            WHERE f.id = formula_detalle.id_formula
              AND f.user_id = auth.uid()
        )
    )
    WITH CHECK (
        EXISTS (
            SELECT 1 FROM public.formulas f
            WHERE f.id = formula_detalle.id_formula
              AND f.user_id = auth.uid()
        )
        AND EXISTS (
            SELECT 1 FROM public.materias_primas mp
            WHERE mp.id = formula_detalle.id_materia_prima
              AND mp.user_id = auth.uid()
        )
    );

DROP POLICY IF EXISTS "lotes_produccion_own_all" ON public.lotes_produccion;
CREATE POLICY "lotes_produccion_own_all" ON public.lotes_produccion
    FOR ALL TO authenticated
    USING (auth.uid() = user_id)
    WITH CHECK (
        auth.uid() = user_id
        AND EXISTS (
            SELECT 1 FROM public.formulas f
            WHERE f.id = lotes_produccion.id_formula
              AND f.user_id = auth.uid()
        )
        AND (
            lotes_produccion.id_solvente IS NULL
            OR EXISTS (
                SELECT 1 FROM public.materias_primas mp
                WHERE mp.id = lotes_produccion.id_solvente
                  AND mp.user_id = auth.uid()
            )
        )
    );

DROP POLICY IF EXISTS "lote_detalle_insumos_own_all" ON public.lote_detalle_insumos;
CREATE POLICY "lote_detalle_insumos_own_all" ON public.lote_detalle_insumos
    FOR ALL TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM public.lotes_produccion lp
            WHERE lp.id = lote_detalle_insumos.id_lote
              AND lp.user_id = auth.uid()
        )
    )
    WITH CHECK (
        EXISTS (
            SELECT 1 FROM public.lotes_produccion lp
            WHERE lp.id = lote_detalle_insumos.id_lote
              AND lp.user_id = auth.uid()
        )
        AND EXISTS (
            SELECT 1 FROM public.materias_primas mp
            WHERE mp.id = lote_detalle_insumos.id_materia_prima
              AND mp.user_id = auth.uid()
        )
    );

-- 5. Restricciones CHECK de concentración (Acordes siempre guardan 100, perfumes (0, 100])
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'chk_formulas_concentracion_rango'
    ) THEN
        ALTER TABLE public.formulas
            ADD CONSTRAINT chk_formulas_concentracion_rango
            CHECK (concentracion_final > 0 AND concentracion_final <= 100) NOT VALID;
        ALTER TABLE public.formulas VALIDATE CONSTRAINT chk_formulas_concentracion_rango;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'chk_lotes_concentracion_rango'
    ) THEN
        ALTER TABLE public.lotes_produccion
            ADD CONSTRAINT chk_lotes_concentracion_rango
            CHECK (concentracion_pct > 0 AND concentracion_pct <= 100) NOT VALID;
        ALTER TABLE public.lotes_produccion VALIDATE CONSTRAINT chk_lotes_concentracion_rango;
    END IF;
END;
$$;

-- 6. Endurecer RPC reponer_stock_materia_prima
CREATE OR REPLACE FUNCTION public.reponer_stock_materia_prima(
    p_id_materia_prima BIGINT,
    p_cantidad NUMERIC
)
RETURNS NUMERIC
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
    v_nuevo_stock NUMERIC;
BEGIN
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'No autenticado';
    END IF;

    IF p_id_materia_prima IS NULL OR p_id_materia_prima <= 0 THEN
        RAISE EXCEPTION 'Materia prima inválida';
    END IF;

    IF p_cantidad IS NULL OR p_cantidad <= 0 OR p_cantidad > 1000000 THEN
        RAISE EXCEPTION 'La cantidad a reponer debe estar entre 0 y 1.000.000 g';
    END IF;

    UPDATE public.materias_primas
    SET stock_actual = stock_actual + p_cantidad
    WHERE id = p_id_materia_prima
      AND user_id = auth.uid()
    RETURNING stock_actual INTO v_nuevo_stock;

    IF v_nuevo_stock IS NULL THEN
        RAISE EXCEPTION 'Materia prima no encontrada';
    END IF;

    RETURN v_nuevo_stock;
END;
$$;

-- 7. Endurecer RPC registrar_lote_produccion
CREATE OR REPLACE FUNCTION public.registrar_lote_produccion(
    p_id_formula BIGINT,
    p_codigo_lote TEXT,
    p_unidades INTEGER,
    p_volumen_total NUMERIC,
    p_concentracion_pct NUMERIC,
    p_id_solvente BIGINT,
    p_es_acorde BOOLEAN,
    p_insumos JSONB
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

    IF NOT EXISTS (
        SELECT 1 FROM public.formulas
        WHERE id = p_id_formula AND user_id = v_user_id
    ) THEN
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

    -- 2. Crear registro de lote en estado MACERACION
    INSERT INTO public.lotes_produccion (
        user_id, codigo_lote, id_formula, es_acorde,
        concentracion_pct, id_solvente, unidades_producidas,
        volumen_total_ml, estado
    )
    VALUES (
        v_user_id, v_codigo_limpio, p_id_formula, COALESCE(p_es_acorde, FALSE),
        p_concentracion_pct, p_id_solvente, p_unidades,
        p_volumen_total, 'MACERACION'
    )
    RETURNING id INTO v_id_lote;

    -- 3. Registrar desglose consolidado y descontar stock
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

    RETURN v_id_lote;
END;
$$;

-- 8. Endurecer RPC avanzar_estado_lote (transiciones estrictamente hacia adelante)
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

    IF v_estado_anterior = 'MADURADO' AND p_nuevo_estado <> 'EMBOTELLADO' THEN
        RAISE EXCEPTION 'Transición de estado inválida';
    END IF;

    UPDATE public.lotes_produccion
    SET estado = p_nuevo_estado
    WHERE id = p_id_lote AND user_id = v_user_id;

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

-- 9. Restringir ejecución de RPCs operativos únicamente al rol authenticated
REVOKE ALL ON FUNCTION public.reponer_stock_materia_prima(BIGINT, NUMERIC) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reponer_stock_materia_prima(BIGINT, NUMERIC) TO authenticated;

REVOKE ALL ON FUNCTION public.registrar_lote_produccion(BIGINT, TEXT, INTEGER, NUMERIC, NUMERIC, BIGINT, BOOLEAN, JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.registrar_lote_produccion(BIGINT, TEXT, INTEGER, NUMERIC, NUMERIC, BIGINT, BOOLEAN, JSONB) TO authenticated;

REVOKE ALL ON FUNCTION public.avanzar_estado_lote(BIGINT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.avanzar_estado_lote(BIGINT, TEXT) TO authenticated;
