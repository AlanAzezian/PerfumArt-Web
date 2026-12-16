'use client';

import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { usePerfumArtData } from '@/components/providers/PerfumArtDataProvider';
import { SimuladorClient } from '@/components/simulador/SimuladorClient';
import AppSectionLoading from '@/app/(app)/loading';

function SimuladorContent() {
  const searchParams = useSearchParams();
  const { formulas, materiasPrimas, familiasOlfativas } = usePerfumArtData();

  const formulaParam = searchParams.get('formula');
  const idNum = formulaParam ? Number(formulaParam) : NaN;
  const idInicial = Number.isInteger(idNum) && idNum > 0 ? idNum : null;

  return (
    <SimuladorClient
      key={idInicial ?? 'default'}
      formulas={formulas}
      materiasPrimas={materiasPrimas}
      familias={familiasOlfativas}
      idInicial={idInicial}
    />
  );
}

export default function SimuladorPage() {
  return (
    <Suspense fallback={<AppSectionLoading />}>
      <SimuladorContent />
    </Suspense>
  );
}
