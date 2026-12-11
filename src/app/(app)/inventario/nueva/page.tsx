import { createClient } from '@/lib/supabase/server';
import type { TipoMateriaPrima } from '@/types/database';
import { MateriaPrimaForm } from '@/components/inventario/MateriaPrimaForm';

export default async function NuevaMateriaPrimaPage() {
  const supabase = await createClient();
  const { data } = await supabase
    .from('tipos_materia_prima')
    .select('*')
    .order('nombre', { ascending: true });

  return <MateriaPrimaForm tipos={(data ?? []) as TipoMateriaPrima[]} />;
}
