'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { sanitizarErrorSupabase } from '@/lib/supabase/errors';
import { normalizarListaTags } from '@/lib/search-helpers';
import { capitalizarNombre } from '@/types/database';

const positiveIdSchema = z.coerce.number().int().positive('Identificador inválido.');

const notasMateriaPrimaSchema = z
  .string()
  .trim()
  .max(1500, 'Las notas no pueden superar los 1500 caracteres.')
  .optional()
  .nullable()
  .transform((val) => (val && val.length > 0 ? val : null));

const tagsSchema = z
  .array(z.string().trim().max(40))
  .max(15, 'Podés agregar hasta 15 palabras clave.')
  .optional()
  .default([])
  .transform((arr) => normalizarListaTags(arr, 15));

const notasYTagsMateriaPrimaSchema = z.object({
  notas: notasMateriaPrimaSchema,
  tags: tagsSchema,
});

const materiaPrimaSchema = z.object({
  nombre: z.string().trim().min(1, 'Ingresá el nombre oficial del insumo').max(120),
  id_tipo: z.coerce.number().int().positive(),
  tipo_materia_prima: z.string().trim().min(1).max(80),
  pureza_concentracion: z.coerce
    .number()
    .finite()
    .gt(0, 'La pureza debe ser mayor a 0%')
    .max(100, 'La pureza no puede superar 100%'),
  stock_actual: z.coerce
    .number()
    .finite()
    .min(0, 'El stock no puede ser negativo')
    .max(10_000_000, 'El stock supera el límite permitido'),
  stock_minimo: z.coerce
    .number()
    .finite()
    .min(0, 'El stock mínimo no puede ser negativo')
    .max(10_000_000, 'El stock mínimo supera el límite permitido'),
  numero_lote_proveedor: z.string().trim().max(60).optional().default('LOTE-BOTICARIO'),
  familia_olfativa: z.string().trim().max(80).optional().default(''),
  estrato_piramide: z.enum(['', 'SALIDA', 'CORAZON', 'FONDO']).optional().default(''),
  notas: notasMateriaPrimaSchema,
  tags: tagsSchema,
});

const umbralSchema = z.coerce
  .number()
  .finite()
  .min(0, 'El umbral mínimo no puede ser negativo.')
  .max(10_000_000, 'El umbral mínimo supera el límite permitido.');

const reposicionSchema = z.coerce
  .number()
  .finite()
  .gt(0, 'La cantidad a reponer debe ser mayor a 0 g.')
  .max(1_000_000, 'La cantidad a reponer no puede superar 1.000.000 g.');

export type MateriaPrimaInput = z.input<typeof materiaPrimaSchema>;

export interface ActionResult<T = undefined> {
  ok: boolean;
  error?: string;
  data?: T;
}

export async function crearMateriaPrima(
  input: MateriaPrimaInput
): Promise<ActionResult<{ id: number }>> {
  const parsed = materiaPrimaSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? 'Datos inválidos' };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: 'Sesión expirada. Volvé a iniciar sesión.' };

  const nombreCapitalizado = capitalizarNombre(parsed.data.nombre);

  const { data, error } = await supabase
    .from('materias_primas')
    .insert({
      user_id: user.id,
      nombre: nombreCapitalizado,
      id_tipo: parsed.data.id_tipo,
      tipo_materia_prima: parsed.data.tipo_materia_prima,
      pureza_concentracion: parsed.data.pureza_concentracion,
      unidad_medida: 'g',
      stock_actual: parsed.data.stock_actual,
      stock_minimo: parsed.data.stock_minimo,
      numero_lote_proveedor: parsed.data.numero_lote_proveedor || 'LOTE-BOTICARIO',
      familia_olfativa: parsed.data.familia_olfativa,
      estrato_piramide: parsed.data.estrato_piramide,
      notas: parsed.data.notas,
      tags: parsed.data.tags,
    })
    .select('id')
    .single();

  if (error || !data) {
    return {
      ok: false,
      error: sanitizarErrorSupabase(error, 'No se pudo guardar la materia prima.', {
        unique: `Ya existe una materia prima llamada "${nombreCapitalizado}" en tu boticario.`,
      }),
    };
  }

  revalidatePath('/inventario');
  return { ok: true, data: { id: data.id } };
}

export async function actualizarMateriaPrima(
  id: number,
  input: MateriaPrimaInput
): Promise<ActionResult> {
  const idParsed = positiveIdSchema.safeParse(id);
  if (!idParsed.success) {
    return { ok: false, error: 'Identificador de materia prima inválido.' };
  }

  const parsed = materiaPrimaSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? 'Datos inválidos' };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: 'Sesión expirada. Volvé a iniciar sesión.' };

  const nombreCapitalizado = capitalizarNombre(parsed.data.nombre);

  const { data: updated, error } = await supabase
    .from('materias_primas')
    .update({
      nombre: nombreCapitalizado,
      id_tipo: parsed.data.id_tipo,
      tipo_materia_prima: parsed.data.tipo_materia_prima,
      pureza_concentracion: parsed.data.pureza_concentracion,
      stock_actual: parsed.data.stock_actual,
      stock_minimo: parsed.data.stock_minimo,
      numero_lote_proveedor: parsed.data.numero_lote_proveedor || 'LOTE-BOTICARIO',
      familia_olfativa: parsed.data.familia_olfativa,
      estrato_piramide: parsed.data.estrato_piramide,
      notas: parsed.data.notas,
      tags: parsed.data.tags,
    })
    .eq('id', idParsed.data)
    .eq('user_id', user.id)
    .select('id')
    .maybeSingle();

  if (error) {
    return {
      ok: false,
      error: sanitizarErrorSupabase(error, 'No se pudo actualizar la materia prima.', {
        unique: `Ya existe otra materia prima llamada "${nombreCapitalizado}".`,
      }),
    };
  }

  if (!updated) {
    return { ok: false, error: 'Materia prima no encontrada.' };
  }

  revalidatePath('/inventario');
  revalidatePath(`/inventario/${idParsed.data}/editar`);
  return { ok: true };
}

export async function actualizarNotasYTagsMateriaPrima(
  id: number,
  input: { notas?: string | null; tags?: string[] }
): Promise<ActionResult<{ notas: string | null; tags: string[] }>> {
  const idParsed = positiveIdSchema.safeParse(id);
  if (!idParsed.success) {
    return { ok: false, error: 'Identificador de materia prima inválido.' };
  }

  const parsed = notasYTagsMateriaPrimaSchema.safeParse(input);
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
  if (!user) return { ok: false, error: 'Sesión expirada. Volvé a iniciar sesión.' };

  const { data: updated, error } = await supabase
    .from('materias_primas')
    .update({
      notas: parsed.data.notas,
      tags: parsed.data.tags,
    })
    .eq('id', idParsed.data)
    .eq('user_id', user.id)
    .select('id')
    .maybeSingle();

  if (error) {
    return {
      ok: false,
      error: sanitizarErrorSupabase(error, 'No se pudieron guardar las notas y palabras clave.'),
    };
  }

  if (!updated) {
    return { ok: false, error: 'Materia prima no encontrada.' };
  }

  revalidatePath('/inventario');
  revalidatePath(`/inventario/${idParsed.data}/editar`);
  return {
    ok: true,
    data: {
      notas: parsed.data.notas,
      tags: parsed.data.tags,
    },
  };
}

export async function actualizarUmbralStock(
  id: number,
  nuevoUmbral: number
): Promise<ActionResult> {
  const idParsed = positiveIdSchema.safeParse(id);
  if (!idParsed.success) {
    return { ok: false, error: 'Identificador de materia prima inválido.' };
  }

  const umbralParsed = umbralSchema.safeParse(nuevoUmbral);
  if (!umbralParsed.success) {
    return {
      ok: false,
      error: umbralParsed.error.issues[0]?.message ?? 'El umbral mínimo no es válido.',
    };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: 'Sesión expirada. Volvé a iniciar sesión.' };

  const { data: updated, error } = await supabase
    .from('materias_primas')
    .update({ stock_minimo: umbralParsed.data })
    .eq('id', idParsed.data)
    .eq('user_id', user.id)
    .select('id')
    .maybeSingle();

  if (error) {
    return {
      ok: false,
      error: sanitizarErrorSupabase(error, 'No se pudo actualizar el umbral mínimo.'),
    };
  }

  if (!updated) {
    return { ok: false, error: 'Materia prima no encontrada.' };
  }

  revalidatePath('/inventario');
  return { ok: true };
}

export async function reponerStock(
  id: number,
  cantidadASumar: number
): Promise<ActionResult<{ nuevoStock: number }>> {
  const idParsed = positiveIdSchema.safeParse(id);
  if (!idParsed.success) {
    return { ok: false, error: 'Identificador de materia prima inválido.' };
  }

  const cantParsed = reposicionSchema.safeParse(cantidadASumar);
  if (!cantParsed.success) {
    return {
      ok: false,
      error: cantParsed.error.issues[0]?.message ?? 'La cantidad a reponer no es válida.',
    };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: 'Sesión expirada. Volvé a iniciar sesión.' };

  const { data, error } = await supabase.rpc('reponer_stock_materia_prima', {
    p_id_materia_prima: idParsed.data,
    p_cantidad: Number(cantParsed.data.toFixed(3)),
  });

  if (error) {
    return {
      ok: false,
      error: sanitizarErrorSupabase(error, 'No se pudo reponer el stock del insumo.'),
    };
  }

  revalidatePath('/inventario');
  return { ok: true, data: { nuevoStock: Number(data) } };
}

export async function eliminarMateriaPrima(id: number): Promise<ActionResult> {
  const idParsed = positiveIdSchema.safeParse(id);
  if (!idParsed.success) {
    return { ok: false, error: 'Identificador de materia prima inválido.' };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: 'Sesión expirada. Volvé a iniciar sesión.' };

  // Verificación explícita de uso en fórmulas
  const { count } = await supabase
    .from('formula_detalle')
    .select('*', { count: 'exact', head: true })
    .eq('id_materia_prima', idParsed.data);

  if ((count ?? 0) > 0) {
    return {
      ok: false,
      error: 'No se puede retirar: este insumo está en uso en fórmulas guardadas.',
    };
  }

  const { error } = await supabase
    .from('materias_primas')
    .delete()
    .eq('id', idParsed.data)
    .eq('user_id', user.id);

  if (error) {
    return {
      ok: false,
      error: sanitizarErrorSupabase(error, 'No se pudo retirar el insumo del boticario.', {
        foreignKey:
          'No se puede retirar: este insumo está referenciado en fórmulas o lotes registrados.',
      }),
    };
  }

  revalidatePath('/inventario');
  return { ok: true };
}
