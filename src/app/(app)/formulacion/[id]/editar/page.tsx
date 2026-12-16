'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { usePerfumArtData } from '@/components/providers/PerfumArtDataProvider';
import { FormulacionClient } from '@/components/formulacion/FormulacionClient';

export default function EditarFormulaPage() {
  const params = useParams<{ id: string }>();
  const { familiasOlfativas, materiasPrimas, formulas } = usePerfumArtData();

  const numericId = Number(params?.id);
  const formula =
    Number.isInteger(numericId) && numericId > 0
      ? formulas.find((f) => f.id === numericId)
      : undefined;

  if (!formula) {
    return (
      <div className="pa-card mx-auto max-w-xl space-y-4 p-6 text-center">
        <h1 className="font-serif text-2xl font-bold text-pa-text">
          Fórmula no encontrada
        </h1>
        <p className="text-sm text-pa-text-2">
          La fórmula o acorde solicitado no existe en tu biblioteca de creaciones.
        </p>
        <Link
          href="/formulacion"
          className="pa-btn-primary inline-flex items-center gap-2 px-5 py-2.5 text-sm"
        >
          <ArrowLeft className="h-4 w-4" />
          Volver a Fórmulas
        </Link>
      </div>
    );
  }

  return (
    <FormulacionClient
      key={formula.id}
      familias={familiasOlfativas}
      materiasPrimas={materiasPrimas}
      formulasGuardadas={formulas}
      tipoInicial={formula.tipo}
      formulaEditarInicial={formula}
    />
  );
}
