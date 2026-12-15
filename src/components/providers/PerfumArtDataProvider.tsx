'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { createClient } from '@/lib/supabase/client';
import type {
  FamiliaOlfativa,
  Formula,
  FormulaDetalle,
  LoteProduccion,
  MateriaPrima,
  TipoMateriaPrima,
} from '@/types/database';

export interface FormulaCompleta extends Formula {
  detalles: FormulaDetalle[];
}

export interface PerfumArtInitialData {
  tiposMateriaPrima: TipoMateriaPrima[];
  familiasOlfativas: FamiliaOlfativa[];
  materiasPrimas: MateriaPrima[];
  formulas: FormulaCompleta[];
  lotes: LoteProduccion[];
}

interface PerfumArtDataContextValue extends PerfumArtInitialData {
  isRefreshing: boolean;
  refreshData: () => Promise<void>;
}

const PerfumArtDataContext = createContext<PerfumArtDataContextValue | null>(null);

export function agruparFormulasConDetalles(
  formulas: Formula[],
  detalles: FormulaDetalle[]
): FormulaCompleta[] {
  const detallesPorFormula = new Map<number, FormulaDetalle[]>();
  for (const d of detalles) {
    const arr = detallesPorFormula.get(d.id_formula) ?? [];
    arr.push(d);
    detallesPorFormula.set(d.id_formula, arr);
  }
  return formulas.map((f) => ({
    ...f,
    detalles: detallesPorFormula.get(f.id) ?? [],
  }));
}

export function PerfumArtDataProvider({
  initialData,
  children,
}: {
  initialData: PerfumArtInitialData;
  children: React.ReactNode;
}) {
  const [data, setData] = useState<PerfumArtInitialData>(initialData);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const inflightRef = useRef<Promise<void> | null>(null);

  // Sincronizar si el layout vuelve a entregar datos frescos desde el servidor
  useEffect(() => {
    setData(initialData);
  }, [initialData]);

  const refreshData = useCallback(async () => {
    if (inflightRef.current) {
      return inflightRef.current;
    }

    const promise = (async () => {
      setIsRefreshing(true);
      try {
        const supabase = createClient();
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
          supabase
            .from('formulas')
            .select('*')
            .order('id', { ascending: false }),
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

        const formulasCompletas = agruparFormulasConDetalles(
          (formulas ?? []) as Formula[],
          (detalles ?? []) as FormulaDetalle[]
        );

        setData((prev) => ({
          tiposMateriaPrima: (tipos as TipoMateriaPrima[] | null) ?? prev.tiposMateriaPrima,
          familiasOlfativas: (familias as FamiliaOlfativa[] | null) ?? prev.familiasOlfativas,
          materiasPrimas: (materiasPrimas as MateriaPrima[] | null) ?? prev.materiasPrimas,
          formulas: formulas ? formulasCompletas : prev.formulas,
          lotes: (lotes as unknown as LoteProduccion[] | null) ?? prev.lotes,
        }));
      } catch {
        // Mantener caché actual si hubo un fallo transitorio de red
      } finally {
        setIsRefreshing(false);
        inflightRef.current = null;
      }
    })();

    inflightRef.current = promise;
    return promise;
  }, []);

  return (
    <PerfumArtDataContext.Provider
      value={{
        ...data,
        isRefreshing,
        refreshData,
      }}
    >
      {children}
    </PerfumArtDataContext.Provider>
  );
}

export function usePerfumArtData() {
  const ctx = useContext(PerfumArtDataContext);
  if (!ctx) {
    throw new Error('usePerfumArtData debe usarse dentro de PerfumArtDataProvider');
  }
  return ctx;
}
