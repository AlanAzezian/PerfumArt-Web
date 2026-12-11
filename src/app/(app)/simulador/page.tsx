import { createClient } from '@/lib/supabase/server';
import type {
  FamiliaOlfativa,
  Formula,
  FormulaDetalle,
  MateriaPrima,
} from '@/types/database';
import {
  SimuladorClient,
  type FormulaSimulador,
} from '@/components/simulador/SimuladorClient';

export default async function SimuladorPage({
  searchParams,
}: {
  searchParams: Promise<{ formula?: string }>;
}) {
  const params = await searchParams;
  const supabase = await createClient();

  const [
    { data: formulas },
    { data: detalles },
    { data: materiasPrimas },
    { data: familias },
  ] = await Promise.all([
    supabase.from('formulas').select('*').order('id', { ascending: false }),
    supabase.from('formula_detalle').select('*'),
    supabase.from('materias_primas').select('*'),
    supabase.from('familias_olfativas').select('*'),
  ]);

  const detallesPorFormula = new Map<number, FormulaDetalle[]>();
  for (const d of (detalles ?? []) as FormulaDetalle[]) {
    const arr = detallesPorFormula.get(d.id_formula) ?? [];
    arr.push(d);
    detallesPorFormula.set(d.id_formula, arr);
  }

  const formulasCompletas: FormulaSimulador[] = ((formulas ?? []) as Formula[]).map(
    (f) => ({
      ...f,
      detalles: detallesPorFormula.get(f.id) ?? [],
    })
  );

  const idNum = params.formula ? Number(params.formula) : NaN;
  const idInicial = Number.isInteger(idNum) ? idNum : null;

  return (
    <SimuladorClient
      formulas={formulasCompletas}
      materiasPrimas={(materiasPrimas ?? []) as MateriaPrima[]}
      familias={(familias ?? []) as FamiliaOlfativa[]}
      idInicial={idInicial}
    />
  );
}
