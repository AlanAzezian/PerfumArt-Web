import { createClient } from '@/lib/supabase/server';
import type { LoteProduccion } from '@/types/database';
import { LotesClient } from '@/components/lotes/LotesClient';

export default async function LotesPage() {
  const supabase = await createClient();
  const { data, error } = await supabase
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
      )
    `
    )
    .order('id', { ascending: false });

  if (error) {
    return (
      <div className="pa-card p-6">
        <p className="text-sm font-semibold text-pa-danger-text">
          Error al cargar lotes de producción: {error.message}
        </p>
      </div>
    );
  }

  return <LotesClient lotes={(data ?? []) as unknown as LoteProduccion[]} />;
}
