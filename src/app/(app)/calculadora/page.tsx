'use client';

import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { usePerfumArtData } from '@/components/providers/PerfumArtDataProvider';
import { CalculadoraClient } from '@/components/calculadora/CalculadoraClient';
import AppSectionLoading from '@/app/(app)/loading';

function CalculadoraContent() {
  const searchParams = useSearchParams();
  const { formulas, materiasPrimas } = usePerfumArtData();

  const formulaParam = searchParams.get('formula');
  const idNum = formulaParam ? Number(formulaParam) : NaN;
  const idInicial = Number.isInteger(idNum) && idNum > 0 ? idNum : null;

  return (
    <CalculadoraClient
      key={idInicial ?? 'default'}
      formulas={formulas}
      materiasPrimas={materiasPrimas}
      idInicial={idInicial}
    />
  );
}

export default function CalculadoraPage() {
  return (
    <Suspense fallback={<AppSectionLoading />}>
      <CalculadoraContent />
    </Suspense>
  );
}
