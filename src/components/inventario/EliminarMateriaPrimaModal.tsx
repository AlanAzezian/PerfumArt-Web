'use client';

import { useState } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import type { MateriaPrima } from '@/types/database';

interface EliminarMateriaPrimaModalProps {
  mp: MateriaPrima | null;
  onClose: () => void;
  onConfirm: (id: number) => Promise<string | null>;
}

export function EliminarMateriaPrimaModal({
  mp,
  onClose,
  onConfirm,
}: EliminarMateriaPrimaModalProps) {
  const [eliminando, setEliminando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!mp) return null;

  const handleConfirm = async () => {
    setError(null);
    setEliminando(true);
    const err = await onConfirm(mp.id);
    setEliminando(false);
    if (err) {
      setError(err);
    } else {
      onClose();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="titulo-eliminar-mp"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-3xl border border-pa-danger-stroke bg-pa-dialog p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-pa-danger-bg text-pa-danger-text">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-pa-danger-text">
                RETIRAR DEL BOTICARIO
              </p>
              <h2 id="titulo-eliminar-mp" className="font-serif text-2xl font-bold text-pa-text">
                Eliminar Insumo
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

        <p className="mt-4 text-sm leading-relaxed text-pa-text-2">
          “<strong className="text-pa-text">{mp.nombre}</strong>” dejará de estar disponible en
          tus fórmulas activas. Esta acción no se puede deshacer.
        </p>

        {error && (
          <div className="mt-4 rounded-xl border border-pa-danger-stroke bg-pa-danger-bg px-4 py-3 text-xs font-medium text-pa-danger-text">
            {error}
          </div>
        )}

        <div className="mt-6 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="pa-btn-outline px-4 py-2.5 text-sm"
          >
            Conservar
          </button>
          <button
            type="button"
            disabled={eliminando}
            onClick={handleConfirm}
            className="rounded-xl border border-pa-danger-stroke bg-pa-danger-bg px-5 py-2.5 text-sm font-bold text-pa-danger-text transition hover:brightness-110 disabled:opacity-50"
          >
            {eliminando ? 'Retirando...' : 'Retirar Insumo'}
          </button>
        </div>
      </div>
    </div>
  );
}
