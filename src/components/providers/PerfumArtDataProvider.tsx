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
  FormulaCompleta,
  FormulaDetalle,
  LoteProduccion,
  MateriaPrima,
  TipoMateriaPrima,
} from '@/types/database';
import { agruparFormulasConDetalles } from '@/types/database';

export type { FormulaCompleta };

export interface PerfumArtInitialData {
  tiposMateriaPrima: TipoMateriaPrima[];
  familiasOlfativas: FamiliaOlfativa[];
  materiasPrimas: MateriaPrima[];
  formulas: FormulaCompleta[];
  lotes: LoteProduccion[];
}

const EMPTY_DATA: PerfumArtInitialData = {
  tiposMateriaPrima: [],
  familiasOlfativas: [],
  materiasPrimas: [],
  formulas: [],
  lotes: [],
};

interface PerfumArtDataContextValue extends PerfumArtInitialData {
  isRefreshing: boolean;
  refreshData: () => Promise<void>;
  clearData: () => void;
}

const PerfumArtDataContext = createContext<PerfumArtDataContextValue | null>(null);

export function PerfumArtDataProvider({
  userId,
  initialData,
  children,
}: {
  userId: string;
  initialData: PerfumArtInitialData;
  children: React.ReactNode;
}) {
  const [data, setData] = useState<PerfumArtInitialData>(initialData);
  const [prevInitialData, setPrevInitialData] = useState<PerfumArtInitialData>(initialData);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const inflightRef = useRef<Promise<void> | null>(null);
  const activeUserIdRef = useRef<string | null>(userId);

  // Sincronizar si el layout entrega un nuevo objeto initialData (patrón oficial sin effect)
  if (initialData !== prevInitialData) {
    setPrevInitialData(initialData);
    setData(initialData);
  }

  const clearData = useCallback(() => {
    activeUserIdRef.current = null;
    inflightRef.current = null;
    setIsRefreshing(false);
    setData(EMPTY_DATA);
  }, []);

  useEffect(() => {
    activeUserIdRef.current = userId;
  }, [userId]);

  // Limpiar memoria automáticamente si la sesión se cierra o cambia de cuenta
  useEffect(() => {
    const supabase = createClient();
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT' || !session?.user) {
        clearData();
        return;
      }

      if (activeUserIdRef.current && session.user.id !== activeUserIdRef.current) {
        clearData();
      }
    });

    return () => {
      subscription.unsubscribe();
    };
  }, [clearData]);

  const refreshData = useCallback(async () => {
    if (!activeUserIdRef.current) return;
    if (inflightRef.current) {
      return inflightRef.current;
    }

    const requestUserId = activeUserIdRef.current;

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

        // Descartar respuesta si el usuario cerró sesión o cambió de cuenta durante el fetch
        if (activeUserIdRef.current !== requestUserId) {
          return;
        }

        const materiasNormalizadas = materiasPrimas
          ? (materiasPrimas as MateriaPrima[]).map((mp) => ({
              ...mp,
              tags: Array.isArray(mp.tags) ? mp.tags : [],
            }))
          : null;

        const formulasNormalizadas = formulas
          ? (formulas as Formula[]).map((f) => ({
              ...f,
              tags: Array.isArray(f.tags) ? f.tags : [],
            }))
          : null;

        const lotesNormalizados = lotes
          ? (lotes as unknown as LoteProduccion[]).map((l) => ({
              ...l,
              tags: Array.isArray(l.tags) ? l.tags : [],
              formula: l.formula
                ? {
                    ...l.formula,
                    tags: Array.isArray(l.formula.tags) ? l.formula.tags : [],
                  }
                : undefined,
            }))
          : null;

        const formulasCompletas = agruparFormulasConDetalles(
          formulasNormalizadas ?? [],
          (detalles ?? []) as FormulaDetalle[]
        );

        setData((prev) => ({
          tiposMateriaPrima: (tipos as TipoMateriaPrima[] | null) ?? prev.tiposMateriaPrima,
          familiasOlfativas: (familias as FamiliaOlfativa[] | null) ?? prev.familiasOlfativas,
          materiasPrimas: materiasNormalizadas ?? prev.materiasPrimas,
          formulas: formulasNormalizadas ? formulasCompletas : prev.formulas,
          lotes: lotesNormalizados ?? prev.lotes,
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
        clearData,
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
