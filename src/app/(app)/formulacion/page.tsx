import { createClient } from '@/lib/supabase/server';
import type {
  FamiliaOlfativa,
  Formula,
  FormulaDetalle,
  MateriaPrima,
  TipoFormulacion,
} from '@/types/database';
import {
  FormulacionClient,
  type FormulaConDetalles,
} from '@/components/formulacion/FormulacionClient';

export default async function FormulacionPage({
  searchParams,
}: {
  searchParams: Promise<{ editar?: string; tipo?: string }>;
}) {
  const params = await searchParams;
  const supabase = await createClient();

  const [
    { data: familias },
    { data: materiasPrimas },
    { data: formulas },
    { data: detalles },
  ] = await Promise.all([
    supabase.from('familias_olfativas').select('*').order('nombre', { ascending: true }),
    supabase.from('materias_primas').select('*').order('nombre', { ascending: true }),
    supabase.from('formulas').select('*').order('id', { ascending: false }),
    supabase.from('formula_detalle').select('*'),
  ]);

  const detallesPorFormula = new Map<number, FormulaDetalle[]>();
  for (const d of (detalles ?? []) as FormulaDetalle[]) {
    const arr = detallesPorFormula.get(d.id_formula) ?? [];
    arr.push(d);
    detallesPorFormula.set(d.id_formula, arr);
  }

  const formulasConDetalles: FormulaConDetalles[] = ((formulas ?? []) as Formula[]).map(
    (f) => ({
      ...f,
      detalles: detallesPorFormula.get(f.id) ?? [],
    })
  );

  const idEditarNum = params.editar ? Number(params.editar) : NaN;
  const formulaEditarInicial = Number.isInteger(idEditarNum)
    ? formulasConDetalles.find((f) => f.id === idEditarNum) ?? null
    : null;

  const tipoInicial: TipoFormulacion =
    params.tipo?.toUpperCase() === 'ACORDE' ? 'ACORDE' : 'PERFUME';

  return (
    <FormulacionClient
      familias={(familias ?? []) as FamiliaOlfativa[]}
      materiasPrimas={(materiasPrimas ?? []) as MateriaPrima[]}
      formulasGuardadas={formulasConDetalles}
      tipoInicial={tipoInicial}
      formulaEditarInicial={formulaEditarInicial}
    />
  );
}
