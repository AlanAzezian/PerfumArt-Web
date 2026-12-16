'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { sanitizarErrorSupabase } from '@/lib/supabase/errors';

const insumoDescuentoSchema = z.object({
  id_materia_prima: z.coerce.number().int().positive(),
  cantidad_requerida: z.coerce.number().finite().gt(0).max(10_000_000),
  unidad_medida: z.string().trim().min(1).max(16).default('g'),
});

const producirLoteSchema = z.object({
  id_formula: z.coerce.number().int().positive(),
  codigo_lote: z.string().trim().min(3, 'El código de lote debe tener al menos 3 caracteres.').max(60),
  unidades: z.coerce.number().int().positive().max(100_000),
  volumen_total: z.coerce.number().finite().gt(0).max(10_000_000),
  concentracion_pct: z.coerce.number().finite().gt(0).max(100),
  id_solvente: z.coerce.number().int().positive().nullable(),
  es_acorde: z.boolean(),
  estado_inicial: z.enum(['MACERACION', 'EMBOTELLADO']).default('MACERACION'),
  insumos: z.array(insumoDescuentoSchema).min(1).max(200),
});

export type ProducirLoteInput = z.input<typeof producirLoteSchema>;

export interface ProducirLoteResult {
  ok: boolean;
  idLote?: number;
  estadoInicial?: 'MACERACION' | 'EMBOTELLADO';
  acordeIncorporado?: boolean;
  error?: string;
}

export async function producirLote(input: ProducirLoteInput): Promise<ProducirLoteResult> {
  const parsed = producirLoteSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? 'Datos de lote inválidos.',
    };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { ok: false, error: 'Sesión expirada. Volvé a iniciar sesión.' };
  }

  const { data, error } = await supabase.rpc('registrar_lote_produccion', {
    p_id_formula: parsed.data.id_formula,
    p_codigo_lote: parsed.data.codigo_lote,
    p_unidades: parsed.data.unidades,
    p_volumen_total: Number(parsed.data.volumen_total.toFixed(3)),
    p_concentracion_pct: Number(parsed.data.concentracion_pct.toFixed(2)),
    p_id_solvente: parsed.data.id_solvente,
    p_es_acorde: parsed.data.es_acorde,
    p_insumos: parsed.data.insumos.map((it) => ({
      id_materia_prima: it.id_materia_prima,
      cantidad_requerida: Number(it.cantidad_requerida.toFixed(4)),
      unidad_medida: it.unidad_medida,
    })),
    p_estado_inicial: parsed.data.estado_inicial,
  });

  if (error) {
    return {
      ok: false,
      error: sanitizarErrorSupabase(error, 'No se pudo registrar el lote de producción.', {
        unique: 'Ya existe un lote registrado con ese código.',
      }),
    };
  }

  const acordeIncorporado =
    parsed.data.estado_inicial === 'EMBOTELLADO' && parsed.data.es_acorde;

  revalidatePath('/inventario');
  revalidatePath('/calculadora');
  revalidatePath('/lotes');
  if (acordeIncorporado) {
    revalidatePath('/formulacion');
  }
  return {
    ok: true,
    idLote: Number(data),
    estadoInicial: parsed.data.estado_inicial,
    acordeIncorporado,
  };
}
