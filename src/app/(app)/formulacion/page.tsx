'use client';

import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import type { TipoFormulacion } from '@/types/database';
import { usePerfumArtData } from '@/components/providers/PerfumArtDataProvider';
import { FormulacionClient } from '@/components/formulacion/FormulacionClient';
import AppSectionLoading from '@/app/(app)/loading';

function FormulacionContent() {
  const searchParams = useSearchParams();
  const { familiasOlfativas, materiasPrimas, formulas } = usePerfumArtData();

  const editarParam = searchParams.get('editar');
  const tipoParam = searchParams.get('tipo');

  const idEditarNum = editarParam ? Number(editarParam) : NaN;
  const formulaEditarInicial = Number.isInteger(idEditarNum)
    ? formulas.find((f) => f.id === idEditarNum) ?? null
    : null;

  const tipoInicial: TipoFormulacion =
    tipoParam?.toUpperCase() === 'ACORDE' ? 'ACORDE' : 'PERFUME';

  return (
    <FormulacionClient
      key={`${formulaEditarInicial?.id ?? 'new'}-${tipoInicial}`}
      familias={familiasOlfativas}
      materiasPrimas={materiasPrimas}
      formulasGuardadas={formulas}
      tipoInicial={tipoInicial}
      formulaEditarInicial={formulaEditarInicial}
    />
  );
}

export default function FormulacionPage() {
  return (
    <Suspense fallback={<AppSectionLoading />}>
      <FormulacionContent />
    </Suspense>
  );
}
