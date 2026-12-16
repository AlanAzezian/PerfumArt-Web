'use client';

import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import type { TipoFormulacion } from '@/types/database';
import { usePerfumArtData } from '@/components/providers/PerfumArtDataProvider';
import { FormulacionClient } from '@/components/formulacion/FormulacionClient';
import AppSectionLoading from '@/app/(app)/loading';

function NuevaFormulaContent() {
  const searchParams = useSearchParams();
  const { familiasOlfativas, materiasPrimas, formulas } = usePerfumArtData();

  const tipoParam = searchParams.get('tipo');
  const tipoInicial: TipoFormulacion =
    tipoParam?.toUpperCase() === 'ACORDE' ? 'ACORDE' : 'PERFUME';

  return (
    <FormulacionClient
      key={`new-${tipoInicial}`}
      familias={familiasOlfativas}
      materiasPrimas={materiasPrimas}
      formulasGuardadas={formulas}
      tipoInicial={tipoInicial}
      formulaEditarInicial={null}
    />
  );
}

export default function NuevaFormulaPage() {
  return (
    <Suspense fallback={<AppSectionLoading />}>
      <NuevaFormulaContent />
    </Suspense>
  );
}
