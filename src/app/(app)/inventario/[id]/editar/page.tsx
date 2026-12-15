'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { usePerfumArtData } from '@/components/providers/PerfumArtDataProvider';
import { MateriaPrimaForm } from '@/components/inventario/MateriaPrimaForm';

export default function EditarMateriaPrimaPage() {
  const params = useParams<{ id: string }>();
  const { materiasPrimas, tiposMateriaPrima } = usePerfumArtData();

  const numericId = Number(params?.id);
  const mp =
    Number.isInteger(numericId) && numericId > 0
      ? materiasPrimas.find((item) => item.id === numericId)
      : undefined;

  if (!mp) {
    return (
      <div className="pa-card mx-auto max-w-xl space-y-4 p-6 text-center">
        <h1 className="font-serif text-2xl font-bold text-pa-text">
          Materia prima no encontrada
        </h1>
        <p className="text-sm text-pa-text-2">
          El insumo solicitado no existe o fue retirado de tu boticario.
        </p>
        <Link
          href="/inventario"
          className="pa-btn-primary inline-flex items-center gap-2 px-5 py-2.5 text-sm"
        >
          <ArrowLeft className="h-4 w-4" />
          Volver al inventario
        </Link>
      </div>
    );
  }

  return (
    <MateriaPrimaForm
      key={mp.id}
      tipos={tiposMateriaPrima}
      materiaInicial={mp}
    />
  );
}
