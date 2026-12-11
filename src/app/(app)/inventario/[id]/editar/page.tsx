import { notFound } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import type { MateriaPrima, TipoMateriaPrima } from '@/types/database';
import { MateriaPrimaForm } from '@/components/inventario/MateriaPrimaForm';

export default async function EditarMateriaPrimaPage({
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
  const [{ data: tipos }, { data: mp }] = await Promise.all([
    supabase.from('tipos_materia_prima').select('*').order('nombre', { ascending: true }),
    supabase.from('materias_primas').select('*').eq('id', numericId).maybeSingle(),
  ]);

  if (!mp) {
    notFound();
  }

  return (
    <MateriaPrimaForm
      tipos={(tipos ?? []) as TipoMateriaPrima[]}
      materiaInicial={mp as MateriaPrima}
    />
  );
}
