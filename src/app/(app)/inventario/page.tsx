import { createClient } from '@/lib/supabase/server';
import type { MateriaPrima } from '@/types/database';
import { InventarioClient } from '@/components/inventario/InventarioClient';

export default async function InventarioPage() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('materias_primas')
    .select('*')
    .order('nombre', { ascending: true });

  if (error) {
    return (
      <div className="pa-card p-6">
        <p className="text-sm font-semibold text-pa-danger-text">
          No se pudo cargar el inventario: {error.message}
        </p>
      </div>
    );
  }

  return <InventarioClient materiasIniciales={(data ?? []) as MateriaPrima[]} />;
}
