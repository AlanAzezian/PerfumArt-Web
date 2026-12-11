'use client';

import { useState } from 'react';
import { PackagePlus, X } from 'lucide-react';
import type { MateriaPrima } from '@/types/database';

interface ReponerStockModalProps {
  mp: MateriaPrima | null;
  onClose: () => void;
  onConfirm: (id: number, cantidad: number) => Promise<string | null>;
}

const PRESETS_GRAMOS = [10, 25, 50, 100];

export function ReponerStockModal({ mp, onClose, onConfirm }: ReponerStockModalProps) {
  const [cantidadStr, setCantidadStr] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!mp) return null;

  const stockActual = Number(mp.stock_actual);
  const suma = Number.parseFloat(cantidadStr);
  const sumaValida = Number.isFinite(suma) && suma > 0;
  const nuevaMasa = sumaValida ? stockActual + suma : stockActual;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!sumaValida) {
      setError('Ingresá una cantidad mayor a 0 g.');
      return;
    }

    setEnviando(true);
    const err = await onConfirm(mp.id, suma);
    setEnviando(false);
    if (err) {
      setError(err);
    } else {
      setCantidadStr('');
      onClose();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="titulo-reponer-stock"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-3xl border border-pa-gold-muted bg-pa-dialog p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-pa-gold-container text-pa-gold">
              <PackagePlus className="h-5 w-5" />
            </div>
            <div>
              <p className="pa-overline">REPOSICIÓN DE BOTICARIO</p>
              <h2 id="titulo-reponer-stock" className="font-serif text-2xl font-bold text-pa-text">
                Reponer Stock
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-2 text-pa-text-2 hover:bg-pa-surface-2 hover:text-pa-text"
            aria-label="Cerrar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <p className="mt-3 text-sm text-pa-text-2">
          <strong className="text-pa-text">{mp.nombre}</strong> · {stockActual.toFixed(1)} g
          disponibles
        </p>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label
              htmlFor="cantidad-reponer"
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-pa-text-2"
            >
              Cantidad a ingresar (gramos)
            </label>
            <div className="relative">
              <input
                id="cantidad-reponer"
                type="number"
                min="0.1"
                step="0.1"
                autoFocus
                value={cantidadStr}
                onChange={(e) => setCantidadStr(e.target.value)}
                placeholder="Ej: 50.0"
                className="pa-input w-full py-3 pl-4 pr-10 text-base font-semibold"
              />
              <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-sm text-pa-hint">
                g
              </span>
            </div>

            {/* Presets rápidos */}
            <div className="mt-2.5 flex flex-wrap gap-2">
              {PRESETS_GRAMOS.map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setCantidadStr(String(g))}
                  className="rounded-full border border-pa-border bg-pa-surface-2 px-3 py-1 text-xs font-semibold text-pa-gold-light transition hover:border-pa-gold"
                >
                  +{g} g
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-pa-gold-muted/40 bg-pa-gold-container/60 px-4 py-3 text-center">
            <p className="text-xs font-medium text-pa-text-2">Nueva masa resultante</p>
            <p className="mt-0.5 font-serif text-2xl font-bold text-pa-gold-light">
              {nuevaMasa.toFixed(1)} g
            </p>
          </div>

          {error && (
            <p className="rounded-xl border border-pa-danger-stroke bg-pa-danger-bg px-3.5 py-2.5 text-xs text-pa-danger-text">
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="pa-btn-outline px-4 py-2.5 text-sm"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={enviando || !sumaValida}
              className="pa-btn-primary px-5 py-2.5 text-sm"
            >
              {enviando ? 'Sumando...' : 'Confirmar Reposición'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
