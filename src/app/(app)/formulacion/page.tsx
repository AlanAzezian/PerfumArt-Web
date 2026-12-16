'use client';

import { Suspense, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { BibliotecaFormulasClient } from '@/components/formulacion/BibliotecaFormulasClient';
import AppSectionLoading from '@/app/(app)/loading';

function FormulacionBibliotecaContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const editarParam = searchParams.get('editar');
  const idEditarNum = editarParam ? Number(editarParam) : NaN;
  const redirigirAEditar = Number.isInteger(idEditarNum) && idEditarNum > 0;

  useEffect(() => {
    if (redirigirAEditar) {
      router.replace(`/formulacion/${idEditarNum}/editar`);
    }
  }, [redirigirAEditar, idEditarNum, router]);

  if (redirigirAEditar) {
    return <AppSectionLoading />;
  }

  return <BibliotecaFormulasClient />;
}

export default function FormulacionPage() {
  return (
    <Suspense fallback={<AppSectionLoading />}>
      <FormulacionBibliotecaContent />
    </Suspense>
  );
}
