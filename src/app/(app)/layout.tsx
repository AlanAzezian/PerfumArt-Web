import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import type {
  FamiliaOlfativa,
  Formula,
  FormulaDetalle,
  LoteProduccion,
  MateriaPrima,
  TipoMateriaPrima,
} from '@/types/database';
import { AppShell } from '@/components/layout/AppShell';
import {
  PerfumArtDataProvider,
  agruparFormulasConDetalles,
  type PerfumArtInitialData,
} from '@/components/providers/PerfumArtDataProvider';

async function AuthenticatedShell({ children }: { children: React.ReactNode }) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/login');
  }

  // Carga paralela única de todo el taller al entrar a (app)
  const [
    { data: tipos },
    { data: familias },
    { data: materiasPrimas },
    { data: formulas },
    { data: detalles },
    { data: lotes },
  ] = await Promise.all([
    supabase
      .from('tipos_materia_prima')
      .select('*')
      .order('nombre', { ascending: true }),
    supabase
      .from('familias_olfativas')
      .select('*')
      .order('nombre', { ascending: true }),
    supabase
      .from('materias_primas')
      .select('*')
      .order('nombre', { ascending: true }),
    supabase.from('formulas').select('*').order('id', { ascending: false }),
    supabase.from('formula_detalle').select('*'),
    supabase
      .from('lotes_produccion')
      .select(
        `
        *,
        formula:formulas (
          id,
          nombre,
          tipo,
          pct_notas_salida,
          pct_notas_corazon,
          pct_notas_fondo,
          concentracion_final
        ),
        solvente:materias_primas!lotes_produccion_id_solvente_fkey (
          id,
          nombre
        )
      `
      )
      .order('id', { ascending: false }),
  ]);

  const initialData: PerfumArtInitialData = {
    tiposMateriaPrima: (tipos ?? []) as TipoMateriaPrima[],
    familiasOlfativas: (familias ?? []) as FamiliaOlfativa[],
    materiasPrimas: (materiasPrimas ?? []) as MateriaPrima[],
    formulas: agruparFormulasConDetalles(
      (formulas ?? []) as Formula[],
      (detalles ?? []) as FormulaDetalle[]
    ),
    lotes: (lotes ?? []) as unknown as LoteProduccion[],
  };

  return (
    <PerfumArtDataProvider initialData={initialData}>
      <AppShell userEmail={user.email ?? null}>{children}</AppShell>
    </PerfumArtDataProvider>
  );
}

function ShellFallback() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-pa-bg text-pa-text">
      <div className="flex flex-col items-center gap-3">
        <div className="h-10 w-10 animate-spin rounded-full border-2 border-pa-border border-t-pa-gold" />
        <p className="text-xs font-semibold uppercase tracking-widest text-pa-gold-muted">
          Cargando laboratorio...
        </p>
      </div>
    </div>
  );
}

export default function ProtectedAppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <Suspense fallback={<ShellFallback />}>
      <AuthenticatedShell>{children}</AuthenticatedShell>
    </Suspense>
  );
}
