'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import type { EscalaTipografica } from '@/types/database';

interface AccessibilityContextValue {
  modoClaro: boolean;
  altoContraste: boolean;
  escalaTipografica: EscalaTipografica;
  setModoClaro: (activo: boolean) => void;
  setAltoContraste: (activo: boolean) => void;
  setEscalaTipografica: (escala: EscalaTipografica) => void;
  modalAbierto: boolean;
  abrirModalAccesibilidad: () => void;
  cerrarModalAccesibilidad: () => void;
}

const AccessibilityContext = createContext<AccessibilityContextValue | null>(null);

const STORAGE_KEY = 'perfumart_a11y_v1';

interface StoredPrefs {
  modoClaro: boolean;
  altoContraste: boolean;
  escalaTipografica: EscalaTipografica;
}

function applyDomAttributes(prefs: StoredPrefs) {
  if (typeof document === 'undefined') return;
  const html = document.documentElement;
  html.setAttribute('data-theme', prefs.modoClaro ? 'light' : 'dark');
  html.setAttribute('data-contrast', prefs.altoContraste ? 'high' : 'normal');
  html.setAttribute('data-scale', String(prefs.escalaTipografica));
}

export function AccessibilityProvider({ children }: { children: React.ReactNode }) {
  const [modoClaro, setModoClaroState] = useState(false);
  const [altoContraste, setAltoContrasteState] = useState(false);
  const [escalaTipografica, setEscalaState] = useState<EscalaTipografica>(1);
  const [modalAbierto, setModalAbierto] = useState(false);

  // Hydrate from localStorage first, then sync with Supabase profile if logged in
  useEffect(() => {
    let cancelled = false;

    const hydrateAndSync = async () => {
      await Promise.resolve();
      if (cancelled) return;

      try {
        const raw = window.localStorage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as Partial<StoredPrefs>;
          const next: StoredPrefs = {
            modoClaro: Boolean(parsed.modoClaro),
            altoContraste: Boolean(parsed.altoContraste),
            escalaTipografica:
              parsed.escalaTipografica === 1.15 || parsed.escalaTipografica === 1.3
                ? parsed.escalaTipografica
                : 1,
          };
          setModoClaroState(next.modoClaro);
          setAltoContrasteState(next.altoContraste);
          setEscalaState(next.escalaTipografica);
          applyDomAttributes(next);
        }
      } catch {
        // Ignore storage errors
      }

      try {
        const supabase = createClient();
        const {
          data: { user },
        } = await supabase.auth.getUser();
        if (!user || cancelled) return;

        const { data } = await supabase
          .from('perfiles_usuario')
          .select('modo_claro, alto_contraste, escala_tipografica')
          .eq('id', user.id)
          .maybeSingle();

        if (data && !cancelled) {
          const escNum = Number(data.escala_tipografica);
          const escala: EscalaTipografica =
            escNum === 1.15 ? 1.15 : escNum === 1.3 ? 1.3 : 1;
          const next: StoredPrefs = {
            modoClaro: Boolean(data.modo_claro),
            altoContraste: Boolean(data.alto_contraste),
            escalaTipografica: escala,
          };
          setModoClaroState(next.modoClaro);
          setAltoContrasteState(next.altoContraste);
          setEscalaState(next.escalaTipografica);
          applyDomAttributes(next);
          window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
        }
      } catch {
        // Ignore if table not yet created
      }
    };

    hydrateAndSync();

    return () => {
      cancelled = true;
    };
  }, []);

  const persistPrefs = useCallback((next: StoredPrefs) => {
    applyDomAttributes(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage errors
    }

    // Best-effort cloud sync
    (async () => {
      try {
        const supabase = createClient();
        const {
          data: { user },
        } = await supabase.auth.getUser();
        if (!user) return;

        await supabase
          .from('perfiles_usuario')
          .update({
            modo_claro: next.modoClaro,
            alto_contraste: next.altoContraste,
            escala_tipografica: next.escalaTipografica,
          })
          .eq('id', user.id);
      } catch {
        // Ignore offline/uninitialized DB errors
      }
    })();
  }, []);

  const setModoClaro = useCallback(
    (activo: boolean) => {
      setModoClaroState(activo);
      persistPrefs({ modoClaro: activo, altoContraste, escalaTipografica });
    },
    [altoContraste, escalaTipografica, persistPrefs]
  );

  const setAltoContraste = useCallback(
    (activo: boolean) => {
      setAltoContrasteState(activo);
      persistPrefs({ modoClaro, altoContraste: activo, escalaTipografica });
    },
    [modoClaro, escalaTipografica, persistPrefs]
  );

  const setEscalaTipografica = useCallback(
    (escala: EscalaTipografica) => {
      setEscalaState(escala);
      persistPrefs({ modoClaro, altoContraste, escalaTipografica: escala });
    },
    [modoClaro, altoContraste, persistPrefs]
  );

  return (
    <AccessibilityContext.Provider
      value={{
        modoClaro,
        altoContraste,
        escalaTipografica,
        setModoClaro,
        setAltoContraste,
        setEscalaTipografica,
        modalAbierto,
        abrirModalAccesibilidad: () => setModalAbierto(true),
        cerrarModalAccesibilidad: () => setModalAbierto(false),
      }}
    >
      {children}
    </AccessibilityContext.Provider>
  );
}

export function useAccessibility() {
  const ctx = useContext(AccessibilityContext);
  if (!ctx) {
    throw new Error('useAccessibility debe usarse dentro de AccessibilityProvider');
  }
  return ctx;
}
