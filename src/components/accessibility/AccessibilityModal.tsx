'use client';

import { Contrast, Moon, Sun, Type, X } from 'lucide-react';
import { useAccessibility } from '@/components/providers/AccessibilityProvider';
import type { EscalaTipografica } from '@/types/database';

const ESCALAS: { valor: EscalaTipografica; label: string }[] = [
  { valor: 1, label: '100%' },
  { valor: 1.15, label: '115%' },
  { valor: 1.3, label: '130%' },
];

export function AccessibilityModal() {
  const {
    modoClaro,
    altoContraste,
    escalaTipografica,
    setModoClaro,
    setAltoContraste,
    setEscalaTipografica,
    modalAbierto,
    cerrarModalAccesibilidad,
  } = useAccessibility();

  if (!modalAbierto) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="titulo-accesibilidad"
      onClick={cerrarModalAccesibilidad}
    >
      <div
        className="w-full max-w-md rounded-3xl border border-pa-gold-muted bg-pa-dialog p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="pa-overline">PREFERENCIAS DE LABORATORIO</p>
            <h2
              id="titulo-accesibilidad"
              className="mt-1 font-serif text-2xl font-bold text-pa-text"
            >
              Accesibilidad y Apariencia
            </h2>
          </div>
          <button
            type="button"
            onClick={cerrarModalAccesibilidad}
            className="rounded-xl p-2 text-pa-text-2 transition hover:bg-pa-surface-2 hover:text-pa-text"
            aria-label="Cerrar panel de accesibilidad"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-6 space-y-4">
          {/* Tema Claro / Oscuro */}
          <div className="flex items-center justify-between gap-4 rounded-2xl border border-pa-border bg-pa-surface p-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-pa-gold-container text-pa-gold-light">
                {modoClaro ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
              </div>
              <div>
                <p className="text-sm font-semibold text-pa-text">Modo Claro (Laboratorio)</p>
                <p className="text-xs text-pa-text-2">
                  {modoClaro
                    ? 'Modo Claro activo · tocá para volver a Oscuro'
                    : 'Modo Oscuro activo · tocá para cambiar a Claro'}
                </p>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={modoClaro}
              onClick={() => setModoClaro(!modoClaro)}
              className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full border transition ${
                modoClaro
                  ? 'border-pa-gold bg-pa-gold'
                  : 'border-pa-outline bg-pa-surface-2'
              }`}
            >
              <span
                className={`inline-block h-5 w-5 transform rounded-full transition ${
                  modoClaro
                    ? 'translate-x-6 bg-pa-bg'
                    : 'translate-x-1 bg-pa-text-2'
                }`}
              />
            </button>
          </div>

          {/* Alto Contraste */}
          <div className="flex items-center justify-between gap-4 rounded-2xl border border-pa-border bg-pa-surface p-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-pa-gold-container text-pa-gold-light">
                <Contrast className="h-5 w-5" />
              </div>
              <div>
                <p className="text-sm font-semibold text-pa-text">Alto Contraste</p>
                <p className="text-xs text-pa-text-2">
                  Refuerza bordes dorados y legibilidad de textos secundarios
                </p>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={altoContraste}
              onClick={() => setAltoContraste(!altoContraste)}
              className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full border transition ${
                altoContraste
                  ? 'border-pa-gold bg-pa-gold'
                  : 'border-pa-outline bg-pa-surface-2'
              }`}
            >
              <span
                className={`inline-block h-5 w-5 transform rounded-full transition ${
                  altoContraste
                    ? 'translate-x-6 bg-pa-bg'
                    : 'translate-x-1 bg-pa-text-2'
                }`}
              />
            </button>
          </div>

          {/* Escala Tipográfica */}
          <div className="rounded-2xl border border-pa-border bg-pa-surface p-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-pa-gold-container text-pa-gold-light">
                  <Type className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-pa-text">Escala Tipográfica</p>
                  <p className="text-xs text-pa-text-2">Ajusta el tamaño de lectura global</p>
                </div>
              </div>
              <span className="rounded-full bg-pa-gold-container px-2.5 py-1 text-xs font-bold text-pa-gold-light">
                {Math.round(escalaTipografica * 100)}%
              </span>
            </div>

            <div className="mt-3 grid grid-cols-3 gap-2">
              {ESCALAS.map((opt) => {
                const activo = escalaTipografica === opt.valor;
                return (
                  <button
                    key={opt.valor}
                    type="button"
                    onClick={() => setEscalaTipografica(opt.valor)}
                    className={`rounded-xl py-2.5 text-sm font-semibold transition ${
                      activo
                        ? 'border border-pa-gold bg-pa-gold-container text-pa-gold-light'
                        : 'border border-pa-border bg-pa-surface-2 text-pa-text-2 hover:text-pa-text'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={cerrarModalAccesibilidad}
          className="pa-btn-primary mt-6 w-full py-3 text-sm"
        >
          Entendido
        </button>
      </div>
    </div>
  );
}
