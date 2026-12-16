'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { sanitizarErrorSupabase } from '@/lib/supabase/errors';
import { normalizarListaTags } from '@/lib/search-helpers';
import { capitalizarNombre } from '@/types/database';

const positiveIdSchema = z.coerce.number().int().positive('Identificador de fórmula inválido.');

const notasFormulaSchema = z
  .string()
  .trim()
  .max(1500, 'Las notas no pueden superar los 1500 caracteres.')
  .optional()
  .nullable()
  .transform((val) => (val && val.length > 0 ? val : null));

const tagsFormulaSchema = z
  .array(z.string().trim().max(40))
  .max(15, 'Podés agregar hasta 15 palabras clave.')
  .optional()
  .default([])
  .transform((arr) => normalizarListaTags(arr, 15));

const contextoCorreccionSchema = z
  .object({
    codigoLote: z.string().trim().max(60).optional(),
    motivoDescarte: z.string().trim().max(300).optional().nullable(),
  })
  .optional();

const ingredienteSchema = z.object({
  id_materia_prima: z.coerce.number().int().positive(),
  estrato: z.enum(['SALIDA', 'CORAZON', 'FONDO']),
  gramos: z.coerce
    .number()
    .finite()
    .gt(0, 'Los gramos deben ser mayores a 0')
    .max(1_000_000, 'La cantidad de gramos supera el límite permitido'),
});

const formulaSchema = z.object({
  nombre: z.string().trim().min(1, 'Ingresá el nombre de la formulación').max(120),
  tipo: z.enum(['PERFUME', 'ACORDE']),
  id_familia: z.coerce.number().int().positive('Seleccioná una familia olfativa'),
  pct_notas_salida: z.coerce.number().finite().min(0).max(100),
  pct_notas_corazon: z.coerce.number().finite().min(0).max(100),
  pct_notas_fondo: z.coerce.number().finite().min(0).max(100),
  concentracion_final: z.coerce.number().finite().gt(0).max(100),
  notas: notasFormulaSchema,
  tags: tagsFormulaSchema,
  ingredientes: z
    .array(ingredienteSchema)
    .min(1, 'Agregá al menos un ingrediente')
    .max(100, 'Una fórmula no puede superar los 100 ingredientes'),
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
  if (!user) return { ok: false, error: 'Sesión expirada. Volvé a iniciar sesión.' };

  // Verificar que todos los ingredientes pertenezcan al usuario y bloquear Acorde dentro de Acorde
  const uniqueMpIds = Array.from(
    new Set(parsed.data.ingredientes.map((i) => i.id_materia_prima))
  );
  const { data: mps, error: errMps } = await supabase
    .from('materias_primas')
    .select('id, tipo_materia_prima')
    .eq('user_id', user.id)
    .in('id', uniqueMpIds);

  if (errMps || !mps || mps.length !== uniqueMpIds.length) {
    return {
      ok: false,
      error: 'Alguno de los ingredientes seleccionados no existe en tu boticario.',
    };
  }

  if (parsed.data.tipo === 'ACORDE') {
    const contieneAcorde = mps.some(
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
      notas: parsed.data.notas,
      tags: parsed.data.tags,
    })
    .select('id')
    .single();

  if (errFormula || !formulaCreada) {
    return {
      ok: false,
      error: sanitizarErrorSupabase(errFormula, 'No se pudo guardar la fórmula.'),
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
    await supabase
      .from('formulas')
      .delete()
      .eq('id', formulaCreada.id)
      .eq('user_id', user.id);
    return {
      ok: false,
      error: sanitizarErrorSupabase(errDetalles, 'No se pudieron guardar los ingredientes de la fórmula.'),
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
  const idParsed = positiveIdSchema.safeParse(idFormula);
  if (!idParsed.success) {
    return { ok: false, error: 'Identificador de fórmula inválido.' };
  }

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
  if (!user) return { ok: false, error: 'Sesión expirada. Volvé a iniciar sesión.' };

  const uniqueMpIds = Array.from(
    new Set(parsed.data.ingredientes.map((i) => i.id_materia_prima))
  );
  const { data: mps, error: errMps } = await supabase
    .from('materias_primas')
    .select('id, tipo_materia_prima')
    .eq('user_id', user.id)
    .in('id', uniqueMpIds);

  if (errMps || !mps || mps.length !== uniqueMpIds.length) {
    return {
      ok: false,
      error: 'Alguno de los ingredientes seleccionados no existe en tu boticario.',
    };
  }

  if (parsed.data.tipo === 'ACORDE') {
    const contieneAcorde = mps.some(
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

  const { data: updatedFormula, error: errUpd } = await supabase
    .from('formulas')
    .update({
      nombre: nombreFinal,
      tipo: parsed.data.tipo,
      id_familia: parsed.data.id_familia,
      pct_notas_salida: parsed.data.pct_notas_salida,
      pct_notas_corazon: parsed.data.pct_notas_corazon,
      pct_notas_fondo: parsed.data.pct_notas_fondo,
      concentracion_final: concentracionFinal,
      notas: parsed.data.notas,
      tags: parsed.data.tags,
    })
    .eq('id', idParsed.data)
    .eq('user_id', user.id)
    .select('id')
    .maybeSingle();

  if (errUpd) {
    return {
      ok: false,
      error: sanitizarErrorSupabase(errUpd, 'No se pudo actualizar la fórmula.'),
    };
  }

  if (!updatedFormula) {
    return { ok: false, error: 'Fórmula no encontrada o sin permisos.' };
  }

  const { error: errDel } = await supabase
    .from('formula_detalle')
    .delete()
    .eq('id_formula', idParsed.data);

  if (errDel) {
    return {
      ok: false,
      error: sanitizarErrorSupabase(errDel, 'No se pudieron actualizar los ingredientes.'),
    };
  }

  const filasDetalle = calculo.detalles.map((d) => ({
    ...d,
    id_formula: idParsed.data,
  }));

  const { error: errIns } = await supabase
    .from('formula_detalle')
    .insert(filasDetalle);

  if (errIns) {
    return {
      ok: false,
      error: sanitizarErrorSupabase(errIns, 'No se pudieron guardar los nuevos ingredientes.'),
    };
  }

  revalidatePath('/formulacion');
  revalidatePath('/simulador');
  revalidatePath('/calculadora');
  return { ok: true, id: idParsed.data };
}

export async function eliminarFormula(idFormula: number): Promise<FormulaActionResult> {
  const idParsed = positiveIdSchema.safeParse(idFormula);
  if (!idParsed.success) {
    return { ok: false, error: 'Identificador de fórmula inválido.' };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: 'Sesión expirada. Volvé a iniciar sesión.' };

  const { error } = await supabase
    .from('formulas')
    .delete()
    .eq('id', idParsed.data)
    .eq('user_id', user.id);

  if (error) {
    return {
      ok: false,
      error: sanitizarErrorSupabase(error, 'No se pudo eliminar la fórmula.', {
        foreignKey:
          'No se puede eliminar: esta fórmula ya tiene lotes de producción registrados.',
      }),
    };
  }

  revalidatePath('/formulacion');
  revalidatePath('/simulador');
  revalidatePath('/calculadora');
  return { ok: true };
}

export interface DuplicarFormulaResult {
  ok: boolean;
  id?: number;
  nombre?: string;
  error?: string;
}

function escaparRegExp(texto: string): string {
  return texto.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function calcularSiguienteNombreVersion(
  nombreOriginal: string,
  nombresExistentes: string[]
): string {
  const limpio = nombreOriginal.trim();
  const matchBase = limpio.match(/^(.*?)\s+v(\d+)$/i);
  const base = (matchBase ? matchBase[1] : limpio).trim() || limpio;
  const versionOriginal = matchBase ? Number.parseInt(matchBase[2], 10) : 1;

  const regexVersion = new RegExp(`^${escaparRegExp(base)}\\s+v(\\d+)$`, 'i');
  let maxVersion = Number.isFinite(versionOriginal) ? versionOriginal : 1;

  for (const existente of nombresExistentes) {
    const m = existente.trim().match(regexVersion);
    if (m) {
      const v = Number.parseInt(m[1], 10);
      if (Number.isFinite(v) && v > maxVersion) {
        maxVersion = v;
      }
    }
  }

  const siguienteVersion = Math.max(2, maxVersion + 1);
  const sufijo = ` v${siguienteVersion}`;
  const baseRecortada = base.slice(0, Math.max(1, 120 - sufijo.length)).trim();
  return `${baseRecortada}${sufijo}`;
}

export async function duplicarFormulaComoVersion(
  idFormula: number,
  contextoCorreccion?: { codigoLote?: string; motivoDescarte?: string | null }
): Promise<DuplicarFormulaResult> {
  const idParsed = positiveIdSchema.safeParse(idFormula);
  if (!idParsed.success) {
    return { ok: false, error: 'Identificador de fórmula inválido.' };
  }

  const ctxParsed = contextoCorreccionSchema.safeParse(contextoCorreccion);
  if (!ctxParsed.success) {
    return { ok: false, error: 'Contexto de corrección inválido.' };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { ok: false, error: 'Sesión expirada. Volvé a iniciar sesión.' };
  }

  const { data: original, error: errOrig } = await supabase
    .from('formulas')
    .select(
      'id, nombre, tipo, id_familia, pct_notas_salida, pct_notas_corazon, pct_notas_fondo, concentracion_final, notas, tags'
    )
    .eq('id', idParsed.data)
    .eq('user_id', user.id)
    .maybeSingle();

  if (errOrig) {
    return {
      ok: false,
      error: sanitizarErrorSupabase(errOrig, 'No se pudo obtener la fórmula original.'),
    };
  }

  if (!original) {
    return { ok: false, error: 'Fórmula no encontrada o sin permisos.' };
  }

  const [{ data: detallesOrig, error: errDet }, { data: todasFormulas }] =
    await Promise.all([
      supabase
        .from('formula_detalle')
        .select('id_materia_prima, estrato, gramos, porcentaje_en_estrato, porcentaje_total')
        .eq('id_formula', original.id),
      supabase.from('formulas').select('nombre').eq('user_id', user.id),
    ]);

  if (errDet) {
    return {
      ok: false,
      error: sanitizarErrorSupabase(errDet, 'No se pudieron leer los ingredientes de la fórmula.'),
    };
  }

  const nombresExistentes = (todasFormulas ?? []).map((f) => f.nombre);
  const nuevoNombre = calcularSiguienteNombreVersion(original.nombre, nombresExistentes);

  const motivoLimpio = (ctxParsed.data?.motivoDescarte ?? '').trim();
  const codigoLoteLimpio = (ctxParsed.data?.codigoLote ?? '').trim();
  const notasOriginales = (original.notas ?? '').trim();

  let notasFinales: string | null = notasOriginales || null;
  if (motivoLimpio) {
    const encabezadoCorreccion = codigoLoteLimpio
      ? `[Corrección de ${codigoLoteLimpio}]: ${motivoLimpio}`
      : `[Corrección]: ${motivoLimpio}`;
    const combinadas = notasOriginales
      ? `${encabezadoCorreccion}\n\n${notasOriginales}`
      : encabezadoCorreccion;
    notasFinales = combinadas.slice(0, 1500);
  }

  const tagsCopiados = normalizarListaTags(
    Array.isArray(original.tags) ? original.tags : [],
    15
  );

  const { data: nuevaFormula, error: errInsert } = await supabase
    .from('formulas')
    .insert({
      user_id: user.id,
      nombre: nuevoNombre,
      tipo: original.tipo,
      id_familia: original.id_familia,
      pct_notas_salida: original.pct_notas_salida,
      pct_notas_corazon: original.pct_notas_corazon,
      pct_notas_fondo: original.pct_notas_fondo,
      concentracion_final: original.concentracion_final,
      notas: notasFinales,
      tags: tagsCopiados,
    })
    .select('id, nombre')
    .single();

  if (errInsert || !nuevaFormula) {
    return {
      ok: false,
      error: sanitizarErrorSupabase(errInsert, 'No se pudo crear la nueva versión de la fórmula.'),
    };
  }

  if (detallesOrig && detallesOrig.length > 0) {
    const filasCopia = detallesOrig.map((d) => ({
      id_formula: nuevaFormula.id,
      id_materia_prima: d.id_materia_prima,
      estrato: d.estrato,
      gramos: d.gramos,
      porcentaje_en_estrato: d.porcentaje_en_estrato,
      porcentaje_total: d.porcentaje_total,
    }));

    const { error: errInsertDet } = await supabase
      .from('formula_detalle')
      .insert(filasCopia);

    if (errInsertDet) {
      await supabase
        .from('formulas')
        .delete()
        .eq('id', nuevaFormula.id)
        .eq('user_id', user.id);

      return {
        ok: false,
        error: sanitizarErrorSupabase(
          errInsertDet,
          'No se pudieron copiar los ingredientes de la fórmula.'
        ),
      };
    }
  }

  revalidatePath('/formulacion');
  revalidatePath('/simulador');
  revalidatePath('/calculadora');

  return { ok: true, id: nuevaFormula.id, nombre: nuevaFormula.nombre };
}
