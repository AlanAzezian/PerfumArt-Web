import { createClient } from '@/lib/supabase/server';
import type { Formula, FormulaDetalle, MateriaPrima } from '@/types/database';
import {
  CalculadoraClient,
  type FormulaCalculadora,
} from '@/components/calculadora/CalculadoraClient';

export default async function CalculadoraPage({
  searchParams,
}: {
  searchParams: Promise<{ formula?: string }>;
}) {
  const params = await searchParams;
  const supabase = await createClient();

  const [{ data: formulas }, { data: detalles }, { data: materiasPrimas }] =
    await Promise.all([
      supabase.from('formulas').select('*').order('id', { ascending: false }),
      supabase.from('formula_detalle').select('*'),
      supabase.from('materias_primas').select('*').order('nombre', { ascending: true }),
    ]);

  const detallesPorFormula = new Map<number, FormulaDetalle[]>();
  for (const d of (detalles ?? []) as FormulaDetalle[]) {
    const arr = detallesPorFormula.get(d.id_formula) ?? [];
    arr.push(d);
    detallesPorFormula.set(d.id_formula, arr);
  }

  const formulasCompletas: FormulaCalculadora[] = ((formulas ?? []) as Formula[]).map(
    (f) => ({
      ...f,
      detalles: detallesPorFormula.get(f.id) ?? [],
    })
  );

  const idNum = params.formula ? Number(params.formula) : NaN;
  const idInicial = Number.isInteger(idNum) ? idNum : null;

  return (
    <CalculadoraClient
      formulas={formulasCompletas}
      materiasPrimas={(materiasPrimas ?? []) as MateriaPrima[]}
      idInicial={idInicial}
    />
  );
}
