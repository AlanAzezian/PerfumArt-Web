'use client';

import { useEffect } from 'react';
import { AlertTriangle, Check, CheckCircle2, X } from 'lucide-react';

export interface ItemVerificacionStock {
  key: string;
  nombre: string;
  requerido: number;
  disponible: number;
}

interface VerificacionStockModalProps {
  abierto: boolean;
  esAcorde: boolean;
  volumenTotal: number;
  items: ItemVerificacionStock[];
  onClose: () => void;
  onProcederMezcla: () => void;
}

export function VerificacionStockModal({
  abierto,
  esAcorde,
  volumenTotal,
  items,
  onClose,
  onProcederMezcla,
}: VerificacionStockModalProps) {
  useEffect(() => {
    if (!abierto) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [abierto, onClose]);

  if (!abierto) return null;

  const totalItems = items.length;
  const itemsCubiertos = items.filter((it) => it.disponible >= it.requerido).length;
  const todoDisponible = totalItems > 0 && itemsCubiertos === totalItems;
  const masaTotalRequerida = items.reduce((sum, it) => sum + it.requerido, 0);
  const unidadTexto = esAcorde ? 'g de acorde' : 'ml';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="titulo-modal-verificacion-stock"
      onClick={onClose}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-3xl border border-pa-gold-muted/70 bg-pa-dialog shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Cabecera limpia */}
        <div className="px-5 pt-5 pb-4 sm:px-6 sm:pt-6">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <p className="pa-overline">CONTROL DE PRODUCCIÓN · VERIFICACIÓN</p>
              <h2
                id="titulo-modal-verificacion-stock"
                className="mt-1 font-serif text-2xl font-bold tracking-tight text-pa-text sm:text-[26px]"
              >
                {todoDisponible ? 'Inventario Suficiente' : 'Stock Insuficiente'}
              </h2>
              <p className="mt-1 text-xs text-pa-text-2">
                Lote de {volumenTotal.toFixed(1)} {unidadTexto}
              </p>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-pa-border bg-pa-surface-2/80 text-pa-text-2 transition hover:border-pa-gold-muted hover:text-pa-text"
              aria-label="Cerrar verificación de stock"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Píldora de estado global */}
          <div
            className={`mt-4 flex items-center justify-between gap-2 rounded-2xl border px-4 py-2.5 ${
              todoDisponible
                ? 'border-[#34D399]/40 bg-[#133D29]'
                : 'border-pa-danger-stroke bg-pa-danger-bg'
            }`}
          >
            <span
              className={`inline-flex items-center gap-2 text-xs font-bold ${
                todoDisponible ? 'text-[#34D399]' : 'text-pa-danger-text'
              }`}
            >
              {todoDisponible ? (
                <CheckCircle2 className="h-4 w-4 shrink-0" />
              ) : (
                <AlertTriangle className="h-4 w-4 shrink-0" />
              )}
              {todoDisponible ? 'Stock 100% Cubierto' : 'Faltante en Boticario'}
            </span>
            <span
              className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-bold tabular-nums ${
                todoDisponible
                  ? 'bg-black/25 text-[#34D399]'
                  : 'bg-black/25 text-pa-danger-text'
              }`}
            >
              {itemsCubiertos} de {totalItems} Insumos
            </span>
          </div>
        </div>

        {/* Lista de insumos escaneable */}
        <div className="flex-1 overflow-y-auto px-5 pb-4 sm:px-6">
          <div className="divide-y divide-pa-border/70 rounded-2xl border border-pa-border bg-pa-surface">
            {items.map((item) => {
              const cubre = item.disponible >= item.requerido;
              const pctUso =
                item.disponible > 0
                  ? Math.min(100, (item.requerido / item.disponible) * 100)
                  : 100;
              const resta = item.disponible - item.requerido;

              return (
                <div key={item.key} className="px-4 py-3.5">
                  {/* Fila superior */}
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span
                        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${
                          cubre
                            ? 'bg-[#133D29] text-[#34D399]'
                            : 'bg-pa-danger-bg text-pa-danger-text'
                        }`}
                      >
                        {cubre ? (
                          <Check className="h-3.5 w-3.5 stroke-[2.5]" />
                        ) : (
                          <AlertTriangle className="h-3.5 w-3.5" />
                        )}
                      </span>
                      <p className="truncate text-sm font-semibold text-pa-text">
                        {item.nombre}
                      </p>
                    </div>

                    <p className="shrink-0 text-right text-xs tabular-nums">
                      <span
                        className={`text-sm font-bold ${
                          cubre ? 'text-[#E5C158]' : 'text-pa-danger-text'
                        }`}
                      >
                        {item.requerido.toFixed(2)} g
                      </span>{' '}
                      <span className="text-pa-text-2/80">
                        / {item.disponible.toFixed(1)} g
                      </span>
                    </p>
                  </div>

                  {/* Micro-barra de progreso fina (4px) */}
                  <div className="mt-2.5 h-1 w-full overflow-hidden rounded-full bg-[#32264A]">
                    <div
                      className={`h-full rounded-full transition-all ${
                        cubre ? 'bg-[#D4AF37]' : 'bg-pa-danger-stroke'
                      }`}
                      style={{ width: `${Math.max(2, Math.round(pctUso))}%` }}
                    />
                  </div>

                  {/* Fila inferior */}
                  <div className="mt-2 flex items-center justify-between text-xs tabular-nums">
                    <span className="text-pa-text-2">
                      {cubre ? `Uso: ${pctUso.toFixed(1)}% del stock` : 'Stock insuficiente'}
                    </span>
                    <span
                      className={`font-semibold ${
                        cubre ? 'text-pa-text-2' : 'text-pa-danger-text'
                      }`}
                    >
                      {cubre
                        ? `Resta: ${resta.toFixed(2)} g`
                        : `Faltan: ${Math.abs(resta).toFixed(2)} g`}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Pie del modal */}
        <div className="space-y-3.5 border-t border-pa-border bg-pa-surface/50 px-5 py-4 sm:px-6 sm:py-5">
          <div className="flex items-center justify-between rounded-xl border border-pa-border bg-pa-surface px-4 py-2.5">
            <span className="text-xs font-semibold uppercase tracking-wider text-pa-text-2">
              Masa total a descontar
            </span>
            <span className="text-base font-bold tabular-nums text-[#E5C158]">
              {masaTotalRequerida.toFixed(2)} g
            </span>
          </div>

          <button
            type="button"
            disabled={!todoDisponible}
            onClick={onProcederMezcla}
            className="flex h-[52px] w-full items-center justify-center rounded-2xl bg-[#D4AF37] px-5 text-sm font-bold text-[#140E1F] shadow-lg transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-45"
          >
            Proceder a Mezcla y Descontar
          </button>
        </div>
      </div>
    </div>
  );
}
