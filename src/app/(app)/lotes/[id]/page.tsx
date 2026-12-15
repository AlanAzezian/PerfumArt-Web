'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { usePerfumArtData } from '@/components/providers/PerfumArtDataProvider';
import { DetalleLoteClient } from '@/components/lotes/DetalleLoteClient';

export default function DetalleLotePage() {
  const params = useParams<{ id: string }>();
  const { lotes, formulas, materiasPrimas } = usePerfumArtData();

  const numericId = Number(params?.id);
  const lote =
    Number.isInteger(numericId) && numericId > 0
      ? lotes.find((item) => item.id === numericId)
      : undefined;

  if (!lote) {
    return (
      <div className="pa-card mx-auto max-w-xl space-y-4 p-6 text-center">
        <h1 className="font-serif text-2xl font-bold text-pa-text">
          Lote no encontrado
        </h1>
        <p className="text-sm text-pa-text-2">
          El lote solicitado no existe en tu historial de producción.
        </p>
        <Link
          href="/lotes"
          className="pa-btn-primary inline-flex items-center gap-2 px-5 py-2.5 text-sm"
        >
          <ArrowLeft className="h-4 w-4" />
          Volver a Lotes
        </Link>
      </div>
    );
  }

  const detallesFormula =
    formulas.find((f) => f.id === lote.id_formula)?.detalles ?? [];

  return (
    <DetalleLoteClient
      key={lote.id}
      lote={lote}
      detallesFormula={detallesFormula}
      materiasPrimas={materiasPrimas}
    />
  );
}
