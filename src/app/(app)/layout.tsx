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
import { agruparFormulasConDetalles } from '@/types/database';
import { AppShell } from '@/components/layout/AppShell';
import {
  PerfumArtDataProvider,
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

  let initialData: PerfumArtInitialData = {
    tiposMateriaPrima: [],
    familiasOlfativas: [],
    materiasPrimas: [],
    formulas: [],
    lotes: [],
  };

  try {
    // Carga paralela única de todo el taller al entrar a (app) con tolerancia a fallos individuales
    const [
      tiposRes,
      familiasRes,
      materiasRes,
      formulasRes,
      detallesRes,
      lotesRes,
    ] = await Promise.allSettled([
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
            concentracion_final,
            notas,
            tags
          ),
          solvente:materias_primas!lotes_produccion_id_solvente_fkey (
            id,
            nombre
          )
        `
        )
        .order('id', { ascending: false }),
    ]);

    const tipos =
      tiposRes.status === 'fulfilled' && !tiposRes.value.error
        ? ((tiposRes.value.data ?? []) as TipoMateriaPrima[])
        : [];
    const familias =
      familiasRes.status === 'fulfilled' && !familiasRes.value.error
        ? ((familiasRes.value.data ?? []) as FamiliaOlfativa[])
        : [];
    const materiasPrimas =
      materiasRes.status === 'fulfilled' && !materiasRes.value.error
        ? ((materiasRes.value.data ?? []) as MateriaPrima[]).map((mp) => ({
            ...mp,
            tags: Array.isArray(mp.tags) ? mp.tags : [],
          }))
        : [];
    const formulas =
      formulasRes.status === 'fulfilled' && !formulasRes.value.error
        ? ((formulasRes.value.data ?? []) as Formula[]).map((f) => ({
            ...f,
            tags: Array.isArray(f.tags) ? f.tags : [],
          }))
        : [];
    const detalles =
      detallesRes.status === 'fulfilled' && !detallesRes.value.error
        ? ((detallesRes.value.data ?? []) as FormulaDetalle[])
        : [];
    const lotes =
      lotesRes.status === 'fulfilled' && !lotesRes.value.error
        ? ((lotesRes.value.data ?? []) as unknown as LoteProduccion[]).map((l) => ({
            ...l,
            tags: Array.isArray(l.tags) ? l.tags : [],
            formula: l.formula
              ? {
                  ...l.formula,
                  tags: Array.isArray(l.formula.tags) ? l.formula.tags : [],
                }
              : undefined,
          }))
        : [];

    initialData = {
      tiposMateriaPrima: tipos,
      familiasOlfativas: familias,
      materiasPrimas,
      formulas: agruparFormulasConDetalles(formulas, detalles),
      lotes,
    };
  } catch {
    // Si hay un fallo inesperado de red, continuar renderizando con listas vacías
  }

  return (
    <PerfumArtDataProvider key={user.id} userId={user.id} initialData={initialData}>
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
