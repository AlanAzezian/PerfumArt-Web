import { notFound } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import type { FormulaDetalle, LoteProduccion, MateriaPrima } from '@/types/database';
import { DetalleLoteClient } from '@/components/lotes/DetalleLoteClient';

export default async function DetalleLotePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const numericId = Number(id);
  if (!Number.isInteger(numericId) || numericId <= 0) {
    notFound();
  }

  const supabase = await createClient();
  const { data: lote } = await supabase
    .from('lotes_produccion')
    .select(
      `
      *,
      formula:formulas (
        id,
        nombre,
        tipo,
        pct_notas_salida,
        pct_notas_corazon,
        pct_notas_fondo,
        concentracion_final
      ),
      solvente:materias_primas!lotes_produccion_id_solvente_fkey (
        id,
        nombre
      )
    `
    )
    .eq('id', numericId)
    .maybeSingle();

  if (!lote) {
    notFound();
  }

  const [{ data: detalles }, { data: materiasPrimas }] = await Promise.all([
    supabase
      .from('formula_detalle')
      .select('*')
      .eq('id_formula', lote.id_formula),
    supabase.from('materias_primas').select('*'),
  ]);

  return (
    <DetalleLoteClient
      lote={lote as unknown as LoteProduccion}
      detallesFormula={(detalles ?? []) as FormulaDetalle[]}
      materiasPrimas={(materiasPrimas ?? []) as MateriaPrima[]}
    />
  );
}
