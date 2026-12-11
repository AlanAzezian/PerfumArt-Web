'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { capitalizarNombre } from '@/types/database';

const materiaPrimaSchema = z.object({
  nombre: z.string().trim().min(1, 'Ingresá el nombre oficial del insumo').max(120),
  id_tipo: z.coerce.number().int().positive(),
  tipo_materia_prima: z.string().trim().min(1),
  pureza_concentracion: z.coerce.number().gt(0, 'La pureza debe ser mayor a 0%').max(100, 'La pureza no puede superar 100%'),
  stock_actual: z.coerce.number().min(0, 'El stock no puede ser negativo'),
  stock_minimo: z.coerce.number().min(0, 'El stock mínimo no puede ser negativo'),
  numero_lote_proveedor: z.string().trim().max(60).optional().default('LOTE-BOTICARIO'),
  familia_olfativa: z.string().trim().max(80).optional().default(''),
  estrato_piramide: z.enum(['', 'SALIDA', 'CORAZON', 'FONDO']).optional().default(''),
});

export type MateriaPrimaInput = z.input<typeof materiaPrimaSchema>;

export interface ActionResult<T = undefined> {
  ok: boolean;
  error?: string;
  data?: T;
}

export async function crearMateriaPrima(input: MateriaPrimaInput): Promise<ActionResult<{ id: number }>> {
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
    })
    .select('id')
    .single();

  if (error) {
    if (error.code === '23505') {
      return { ok: false, error: `Ya existe una materia prima llamada "${nombreCapitalizado}" en tu boticario.` };
    }
    return { ok: false, error: `Error al guardar: ${error.message}` };
  }

  revalidatePath('/inventario');
  return { ok: true, data: { id: data.id } };
}

export async function actualizarMateriaPrima(
  id: number,
  input: MateriaPrimaInput
): Promise<ActionResult> {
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

  const { error } = await supabase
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
    })
    .eq('id', id)
    .eq('user_id', user.id);

  if (error) {
    if (error.code === '23505') {
      return { ok: false, error: `Ya existe otra materia prima llamada "${nombreCapitalizado}".` };
    }
    return { ok: false, error: `Error al actualizar: ${error.message}` };
  }

  revalidatePath('/inventario');
  revalidatePath(`/inventario/${id}/editar`);
  return { ok: true };
}

export async function actualizarUmbralStock(
  id: number,
  nuevoUmbral: number
): Promise<ActionResult> {
  if (!Number.isFinite(nuevoUmbral) || nuevoUmbral < 0) {
    return { ok: false, error: 'El umbral mínimo no puede ser negativo.' };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: 'Sesión expirada.' };

  const { error } = await supabase
    .from('materias_primas')
    .update({ stock_minimo: nuevoUmbral })
    .eq('id', id)
    .eq('user_id', user.id);

  if (error) {
    return { ok: false, error: `Error al actualizar umbral: ${error.message}` };
  }

  revalidatePath('/inventario');
  return { ok: true };
}

export async function reponerStock(
  id: number,
  cantidadASumar: number
): Promise<ActionResult<{ nuevoStock: number }>> {
  if (!Number.isFinite(cantidadASumar) || cantidadASumar <= 0) {
    return { ok: false, error: 'La cantidad a reponer debe ser mayor a 0 g.' };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc('reponer_stock_materia_prima', {
    p_id_materia_prima: id,
    p_cantidad: cantidadASumar,
  });

  if (error) {
    return { ok: false, error: error.message };
  }

  revalidatePath('/inventario');
  return { ok: true, data: { nuevoStock: Number(data) } };
}

export async function eliminarMateriaPrima(id: number): Promise<ActionResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: 'Sesión expirada.' };

  // Verificación explícita de uso en fórmulas (igual que OpenHelper.estaEnUsoEnFormulas)
  const { count } = await supabase
    .from('formula_detalle')
    .select('*', { count: 'exact', head: true })
    .eq('id_materia_prima', id);

  if ((count ?? 0) > 0) {
    return {
      ok: false,
      error: 'No se puede retirar: este insumo está en uso en fórmulas guardadas.',
    };
  }

  const { error } = await supabase
    .from('materias_primas')
    .delete()
    .eq('id', id)
    .eq('user_id', user.id);

  if (error) {
    if (error.code === '23503') {
      return {
        ok: false,
        error: 'No se puede retirar: este insumo está referenciado en fórmulas o lotes registrados.',
      };
    }
    return { ok: false, error: `Error al retirar del boticario: ${error.message}` };
  }

  revalidatePath('/inventario');
  return { ok: true };
}
