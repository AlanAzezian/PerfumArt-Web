'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { sanitizarErrorSupabase } from '@/lib/supabase/errors';
import { normalizarListaTags } from '@/lib/search-helpers';
import type { EstadoLote } from '@/types/database';

const avanzarLoteSchema = z.object({
  idLote: z.coerce.number().int().positive('Identificador de lote inválido.'),
  nuevoEstado: z.enum(['MADURADO', 'EMBOTELLADO']),
});

export interface AvanzarEstadoResult {
  ok: boolean;
  estado?: EstadoLote;
  acordeIncorporado?: boolean;
  error?: string;
}

const descartarLoteSchema = z.object({
  idLote: z.coerce.number().int().positive('Identificador de lote inválido.'),
  motivo: z
    .string()
    .trim()
    .max(300, 'El motivo de descarte no puede superar los 300 caracteres.')
    .optional()
    .default(''),
});

export interface DescartarLoteResult {
  ok: boolean;
  estado?: EstadoLote;
  motivoDescarte?: string | null;
  error?: string;
}

export async function descartarLote(
  idLote: number,
  motivo?: string
): Promise<DescartarLoteResult> {
  const parsedInput = descartarLoteSchema.safeParse({
    idLote,
    motivo: motivo ?? '',
  });
  if (!parsedInput.success) {
    return {
      ok: false,
      error: parsedInput.error.issues[0]?.message ?? 'Datos de descarte inválidos.',
    };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { ok: false, error: 'Sesión expirada. Volvé a iniciar sesión.' };
  }

  const motivoLimpio = parsedInput.data.motivo || null;

  const { data, error } = await supabase.rpc('descartar_lote_produccion', {
    p_id_lote: parsedInput.data.idLote,
    p_motivo: motivoLimpio,
  });

  if (error) {
    return {
      ok: false,
      error: sanitizarErrorSupabase(error, 'No se pudo marcar el lote como descartado.'),
    };
  }

  const parsed = data as {
    ok?: boolean;
    estado?: EstadoLote;
    motivo_descarte?: string | null;
  } | null;

  revalidatePath('/lotes');
  revalidatePath(`/lotes/${parsedInput.data.idLote}`);

  return {
    ok: true,
    estado: parsed?.estado ?? 'DESCARTADO',
    motivoDescarte: parsed?.motivo_descarte ?? motivoLimpio,
  };
}

export async function certificarAvanceLote(
  idLote: number,
  nuevoEstado: EstadoLote
): Promise<AvanzarEstadoResult> {
  const parsedInput = avanzarLoteSchema.safeParse({ idLote, nuevoEstado });
  if (!parsedInput.success) {
    return {
      ok: false,
      error: parsedInput.error.issues[0]?.message ?? 'Solicitud de avance de lote inválida.',
    };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { ok: false, error: 'Sesión expirada. Volvé a iniciar sesión.' };
  }

  const { data, error } = await supabase.rpc('avanzar_estado_lote', {
    p_id_lote: parsedInput.data.idLote,
    p_nuevo_estado: parsedInput.data.nuevoEstado,
  });

  if (error) {
    return {
      ok: false,
      error: sanitizarErrorSupabase(error, 'No se pudo actualizar el estado del lote.'),
    };
  }

  const parsed = data as {
    ok?: boolean;
    estado?: EstadoLote;
    acorde_incorporado?: boolean;
  } | null;

  revalidatePath('/lotes');
  revalidatePath(`/lotes/${parsedInput.data.idLote}`);
  revalidatePath('/inventario');
  revalidatePath('/formulacion');

  return {
    ok: true,
    estado: parsed?.estado ?? parsedInput.data.nuevoEstado,
    acordeIncorporado: Boolean(parsed?.acorde_incorporado),
  };
}

const notasYTagsLoteSchema = z.object({
  idLote: z.coerce.number().int().positive('Identificador de lote inválido.'),
  notas: z
    .string()
    .trim()
    .max(2000, 'Las notas del lote no pueden superar los 2000 caracteres.')
    .optional()
    .nullable()
    .transform((val) => (val && val.length > 0 ? val : null)),
  tags: z
    .array(z.string().trim().max(40))
    .max(15, 'Podés agregar hasta 15 palabras clave.')
    .optional()
    .default([])
    .transform((arr) => normalizarListaTags(arr, 15)),
});

export interface ActualizarNotasLoteResult {
  ok: boolean;
  notas?: string | null;
  tags?: string[];
  error?: string;
}

export async function actualizarNotasYTagsLote(
  idLote: number,
  input: { notas?: string | null; tags?: string[] }
): Promise<ActualizarNotasLoteResult> {
  const parsed = notasYTagsLoteSchema.safeParse({
    idLote,
    notas: input.notas ?? null,
    tags: input.tags ?? [],
  });
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? 'Las notas o palabras clave no son válidas.',
    };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { ok: false, error: 'Sesión expirada. Volvé a iniciar sesión.' };
  }

  const { data: updated, error } = await supabase
    .from('lotes_produccion')
    .update({
      notas: parsed.data.notas,
      tags: parsed.data.tags,
    })
    .eq('id', parsed.data.idLote)
    .eq('user_id', user.id)
    .select('id')
    .maybeSingle();

  if (error) {
    return {
      ok: false,
      error: sanitizarErrorSupabase(error, 'No se pudo guardar la bitácora del lote.'),
    };
  }

  if (!updated) {
    return { ok: false, error: 'Lote no encontrado.' };
  }

  revalidatePath('/lotes');
  revalidatePath(`/lotes/${parsed.data.idLote}`);

  return {
    ok: true,
    notas: parsed.data.notas,
    tags: parsed.data.tags,
  };
}
