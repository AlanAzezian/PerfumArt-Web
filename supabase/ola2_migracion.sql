-- ============================================================================
-- PERFUMART WEB — OLA 2: BITÁCORA DEL PERFUMISTA (NOTAS + PALABRAS CLAVE/TAGS)
-- Script 100% idempotente y no destructivo.
-- Ejecutar completo en Supabase SQL Editor.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. COLUMNAS notas Y tags EN materias_primas, formulas Y lotes_produccion
-- ----------------------------------------------------------------------------

ALTER TABLE public.materias_primas
    ADD COLUMN IF NOT EXISTS notas TEXT,
    ADD COLUMN IF NOT EXISTS tags TEXT[] NOT NULL DEFAULT '{}';

ALTER TABLE public.formulas
    ADD COLUMN IF NOT EXISTS notas TEXT,
    ADD COLUMN IF NOT EXISTS tags TEXT[] NOT NULL DEFAULT '{}';

ALTER TABLE public.lotes_produccion
    ADD COLUMN IF NOT EXISTS notas TEXT,
    ADD COLUMN IF NOT EXISTS tags TEXT[] NOT NULL DEFAULT '{}';

-- ----------------------------------------------------------------------------
-- 2. CONSTRAINTS CHECK DE LONGITUD Y CARDINALIDAD (VERIFICANDO pg_constraint)
-- ----------------------------------------------------------------------------

DO $$
BEGIN
    -- materias_primas
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'chk_materias_primas_notas_len'
    ) THEN
        ALTER TABLE public.materias_primas
            ADD CONSTRAINT chk_materias_primas_notas_len
            CHECK (notas IS NULL OR char_length(notas) <= 1500);
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'chk_materias_primas_tags_max'
    ) THEN
        ALTER TABLE public.materias_primas
            ADD CONSTRAINT chk_materias_primas_tags_max
            CHECK (cardinality(tags) <= 15);
    END IF;

    -- formulas
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'chk_formulas_notas_len'
    ) THEN
        ALTER TABLE public.formulas
            ADD CONSTRAINT chk_formulas_notas_len
            CHECK (notas IS NULL OR char_length(notas) <= 1500);
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'chk_formulas_tags_max'
    ) THEN
        ALTER TABLE public.formulas
            ADD CONSTRAINT chk_formulas_tags_max
            CHECK (cardinality(tags) <= 15);
    END IF;

    -- lotes_produccion
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'chk_lotes_notas_len'
    ) THEN
        ALTER TABLE public.lotes_produccion
            ADD CONSTRAINT chk_lotes_notas_len
            CHECK (notas IS NULL OR char_length(notas) <= 2000);
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'chk_lotes_tags_max'
    ) THEN
        ALTER TABLE public.lotes_produccion
            ADD CONSTRAINT chk_lotes_tags_max
            CHECK (cardinality(tags) <= 15);
    END IF;
END;
$$;
