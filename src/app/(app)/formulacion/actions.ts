'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { capitalizarNombre } from '@/types/database';

const ingredienteSchema = z.object({
  id_materia_prima: z.coerce.number().int().positive(),
  estrato: z.enum(['SALIDA', 'CORAZON', 'FONDO']),
  gramos: z.coerce.number().gt(0, 'Los gramos deben ser mayores a 0'),
});

const formulaSchema = z.object({
  nombre: z.string().trim().min(1, 'Ingresá el nombre de la formulación').max(120),
  tipo: z.enum(['PERFUME', 'ACORDE']),
  id_familia: z.coerce.number().int().positive('Seleccioná una familia olfativa'),
  pct_notas_salida: z.coerce.number().min(0).max(100),
  pct_notas_corazon: z.coerce.number().min(0).max(100),
  pct_notas_fondo: z.coerce.number().min(0).max(100),
  concentracion_final: z.coerce.number().gt(0).max(100),
  ingredientes: z.array(ingredienteSchema).min(1, 'Agregá al menos un ingrediente'),
});

export type FormulaInput = z.input<typeof formulaSchema>;

export interface FormulaActionResult {
  ok: boolean;
  error?: string;
  id?: number;
}

function validarYCalcularDetalles(data: z.infer<typeof formulaSchema>) {
  const sumaPiramide =
    data.pct_notas_salida + data.pct_notas_corazon + data.pct_notas_fondo;
  if (Math.abs(sumaPiramide - 100) > 0.01) {
    return { error: 'La distribución teórica debe sumar exactamente 100%.' };
  }

  let gramosSalida = 0;
  let gramosCorazon = 0;
  let gramosFondo = 0;

  for (const item of data.ingredientes) {
    if (item.estrato === 'SALIDA') gramosSalida += item.gramos;
    else if (item.estrato === 'CORAZON') gramosCorazon += item.gramos;
    else gramosFondo += item.gramos;
  }

  if (data.tipo === 'PERFUME') {
    if (gramosSalida <= 0 || gramosCorazon <= 0 || gramosFondo <= 0) {
      return {
        error: 'Un perfume completo requiere ingredientes en Salida, Corazón y Fondo.',
      };
    }
  }

  const detalles = data.ingredientes.map((item) => {
    let gramosEstrato = 1;
    let pctTeoricoEstrato = 0;

    if (item.estrato === 'SALIDA') {
      gramosEstrato = gramosSalida > 0 ? gramosSalida : 1;
      pctTeoricoEstrato = data.pct_notas_salida;
    } else if (item.estrato === 'CORAZON') {
      gramosEstrato = gramosCorazon > 0 ? gramosCorazon : 1;
      pctTeoricoEstrato = data.pct_notas_corazon;
    } else {
      gramosEstrato = gramosFondo > 0 ? gramosFondo : 1;
      pctTeoricoEstrato = data.pct_notas_fondo;
    }

    const porcentajeEnEstrato = (item.gramos / gramosEstrato) * 100;
    const porcentajeTotal = (porcentajeEnEstrato / 100) * pctTeoricoEstrato;

    return {
      id_materia_prima: item.id_materia_prima,
      estrato: item.estrato,
      gramos: Number(item.gramos.toFixed(4)),
      porcentaje_en_estrato: Number(porcentajeEnEstrato.toFixed(2)),
      porcentaje_total: Number(porcentajeTotal.toFixed(2)),
    };
  });

  return { detalles };
}

export async function crearFormula(input: FormulaInput): Promise<FormulaActionResult> {
  const parsed = formulaSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? 'Datos inválidos' };
  }

  const calculo = validarYCalcularDetalles(parsed.data);
  if ('error' in calculo) {
    return { ok: false, error: calculo.error };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: 'Sesión expirada.' };

  // Bloqueo de seguridad: un Acorde no puede contener otro Acorde
  if (parsed.data.tipo === 'ACORDE') {
    const mpIds = parsed.data.ingredientes.map((i) => i.id_materia_prima);
    const { data: mps } = await supabase
      .from('materias_primas')
      .select('id, tipo_materia_prima')
      .in('id', mpIds);

    const contieneAcorde = (mps ?? []).some(
      (m) => (m.tipo_materia_prima || '').toLowerCase() === 'acorde'
    );
    if (contieneAcorde) {
      return {
        ok: false,
        error: 'Un acorde aromático no puede contener otros acordes como ingredientes.',
      };
    }
  }

  const nombreFinal = capitalizarNombre(parsed.data.nombre);
  const concentracionFinal =
    parsed.data.tipo === 'ACORDE' ? 100 : parsed.data.concentracion_final;

  const { data: formulaCreada, error: errFormula } = await supabase
    .from('formulas')
    .insert({
      user_id: user.id,
      nombre: nombreFinal,
      tipo: parsed.data.tipo,
      id_familia: parsed.data.id_familia,
      pct_notas_salida: parsed.data.pct_notas_salida,
      pct_notas_corazon: parsed.data.pct_notas_corazon,
      pct_notas_fondo: parsed.data.pct_notas_fondo,
      concentracion_final: concentracionFinal,
    })
    .select('id')
    .single();

  if (errFormula || !formulaCreada) {
    return {
      ok: false,
      error: `Error al guardar la fórmula: ${errFormula?.message ?? 'desconocido'}`,
    };
  }

  const filasDetalle = calculo.detalles.map((d) => ({
    ...d,
    id_formula: formulaCreada.id,
  }));

  const { error: errDetalles } = await supabase
    .from('formula_detalle')
    .insert(filasDetalle);

  if (errDetalles) {
    // Rollback manual del encabezado si falló el detalle
    await supabase.from('formulas').delete().eq('id', formulaCreada.id);
    return {
      ok: false,
      error: `Error al guardar ingredientes: ${errDetalles.message}`,
    };
  }

  revalidatePath('/formulacion');
  revalidatePath('/simulador');
  revalidatePath('/calculadora');
  return { ok: true, id: formulaCreada.id };
}

export async function actualizarFormula(
  idFormula: number,
  input: FormulaInput
): Promise<FormulaActionResult> {
  const parsed = formulaSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? 'Datos inválidos' };
  }

  const calculo = validarYCalcularDetalles(parsed.data);
  if ('error' in calculo) {
    return { ok: false, error: calculo.error };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: 'Sesión expirada.' };

  if (parsed.data.tipo === 'ACORDE') {
    const mpIds = parsed.data.ingredientes.map((i) => i.id_materia_prima);
    const { data: mps } = await supabase
      .from('materias_primas')
      .select('id, tipo_materia_prima')
      .in('id', mpIds);

    const contieneAcorde = (mps ?? []).some(
      (m) => (m.tipo_materia_prima || '').toLowerCase() === 'acorde'
    );
    if (contieneAcorde) {
      return {
        ok: false,
        error: 'Un acorde aromático no puede contener otros acordes como ingredientes.',
      };
    }
  }

  const nombreFinal = capitalizarNombre(parsed.data.nombre);
  const concentracionFinal =
    parsed.data.tipo === 'ACORDE' ? 100 : parsed.data.concentracion_final;

  const { error: errUpd } = await supabase
    .from('formulas')
    .update({
      nombre: nombreFinal,
      tipo: parsed.data.tipo,
      id_familia: parsed.data.id_familia,
      pct_notas_salida: parsed.data.pct_notas_salida,
      pct_notas_corazon: parsed.data.pct_notas_corazon,
      pct_notas_fondo: parsed.data.pct_notas_fondo,
      concentracion_final: concentracionFinal,
    })
    .eq('id', idFormula)
    .eq('user_id', user.id);

  if (errUpd) {
    return { ok: false, error: `Error al actualizar fórmula: ${errUpd.message}` };
  }

  const { error: errDel } = await supabase
    .from('formula_detalle')
    .delete()
    .eq('id_formula', idFormula);

  if (errDel) {
    return { ok: false, error: `Error al actualizar ingredientes: ${errDel.message}` };
  }

  const filasDetalle = calculo.detalles.map((d) => ({
    ...d,
    id_formula: idFormula,
  }));

  const { error: errIns } = await supabase
    .from('formula_detalle')
    .insert(filasDetalle);

  if (errIns) {
    return { ok: false, error: `Error al guardar nuevos ingredientes: ${errIns.message}` };
  }

  revalidatePath('/formulacion');
  revalidatePath('/simulador');
  revalidatePath('/calculadora');
  return { ok: true, id: idFormula };
}

export async function eliminarFormula(idFormula: number): Promise<FormulaActionResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: 'Sesión expirada.' };

  const { error } = await supabase
    .from('formulas')
    .delete()
    .eq('id', idFormula)
    .eq('user_id', user.id);

  if (error) {
    if (error.code === '23503') {
      return {
        ok: false,
        error: 'No se puede eliminar: esta fórmula ya tiene lotes de producción registrados.',
      };
    }
    return { ok: false, error: `Error al eliminar: ${error.message}` };
  }

  revalidatePath('/formulacion');
  revalidatePath('/simulador');
  revalidatePath('/calculadora');
  return { ok: true };
}
