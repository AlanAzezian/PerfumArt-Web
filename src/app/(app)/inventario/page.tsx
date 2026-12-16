'use client';

import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { InventarioClient } from '@/components/inventario/InventarioClient';
import AppSectionLoading from '@/app/(app)/loading';

function InventarioContent() {
  const searchParams = useSearchParams();
  const criticosParam = searchParams.get('criticos');
  const soloCriticosInicial = criticosParam === '1' || criticosParam === 'true';

  return (
    <InventarioClient
      key={soloCriticosInicial ? 'inventario-criticos' : 'inventario-todos'}
      soloCriticosInicial={soloCriticosInicial}
    />
  );
}

export default function InventarioPage() {
  return (
    <Suspense fallback={<AppSectionLoading />}>
      <InventarioContent />
    </Suspense>
  );
}
