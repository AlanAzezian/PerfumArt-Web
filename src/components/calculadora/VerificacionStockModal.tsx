'use client';

import { useEffect } from 'react';
import { AlertTriangle, Check, X } from 'lucide-react';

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

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="titulo-modal-verificacion-stock"
      onClick={onClose}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-[#3A2D54] bg-[#1B1429] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Cabecera */}
        <div className="px-5 pt-5 pb-4 sm:px-6 sm:pt-6">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#D4AF37]">
                CONTROL DE PRODUCCIÓN · VERIFICACIÓN
              </p>
              <h2
                id="titulo-modal-verificacion-stock"
                className="mt-1 font-serif text-2xl font-bold tracking-tight text-[#F5F0FA] sm:text-[28px]"
              >
                {todoDisponible ? 'Inventario Suficiente' : 'Stock Insuficiente'}
              </h2>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#2B2140] text-[#A99EB8] transition hover:bg-[#362A4F] hover:text-white"
              aria-label="Cerrar verificación de stock"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Píldora de estado global */}
          <div
            className={`mt-4 flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 ${
              todoDisponible
                ? 'border-[#6B5A2E] bg-[#352C1B]/90'
                : 'border-[#7F2D3A] bg-[#3F1D24]'
            }`}
          >
            <span
              className={`inline-flex items-center gap-2.5 text-xs font-semibold ${
                todoDisponible ? 'text-[#E5C158]' : 'text-[#F87171]'
              }`}
            >
              {todoDisponible ? (
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#E5C158] text-[#1B1429]">
                  <Check className="h-3.5 w-3.5 stroke-[3]" />
                </span>
              ) : (
                <AlertTriangle className="h-4 w-4 shrink-0 text-[#F87171]" />
              )}
              {todoDisponible ? 'Stock 100% Cubierto' : 'Faltante en Boticario'}
            </span>
            <span
              className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tabular-nums ${
                todoDisponible
                  ? 'border-[#453663] bg-[#2A213D] text-[#C4B8D9]'
                  : 'border-[#7F2D3A] bg-[#2D1419] text-[#F87171]'
              }`}
            >
              {itemsCubiertos} de {totalItems} Insumos
            </span>
          </div>
        </div>

        {/* Lista de insumos de borde a borde */}
        <div className="pa-scrollbar flex-1 overflow-y-auto border-y border-[#2E2344]">
          <div className="divide-y divide-[#2A203E]">
            {items.map((item) => {
              const cubre = item.disponible >= item.requerido;
              const pctUso =
                item.disponible > 0
                  ? Math.min(100, (item.requerido / item.disponible) * 100)
                  : 100;
              const resta = item.disponible - item.requerido;

              return (
                <div key={item.key} className="px-5 py-3.5 sm:px-6">
                  {/* Fila superior */}
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span
                        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${
                          cubre
                            ? 'bg-[#E5C158] text-[#1B1429]'
                            : 'bg-[#F87171] text-[#1B1429]'
                        }`}
                      >
                        {cubre ? (
                          <Check className="h-3 w-3 stroke-[3]" />
                        ) : (
                          <AlertTriangle className="h-3 w-3 stroke-[2.5]" />
                        )}
                      </span>
                      <p className="truncate text-sm font-semibold text-white">
                        {item.nombre}
                      </p>
                    </div>

                    <p className="shrink-0 text-right text-xs tabular-nums">
                      <span
                        className={`text-sm font-bold ${
                          cubre ? 'text-[#E5C158]' : 'text-[#F87171]'
                        }`}
                      >
                        {item.requerido.toFixed(2)} g
                      </span>{' '}
                      <span className="text-[#8E82A3]">
                        / {item.disponible.toFixed(1)} g
                      </span>
                    </p>
                  </div>

                  {/* Micro-barra de progreso */}
                  <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-[#2E2344]">
                    <div
                      className={`h-full rounded-full transition-all ${
                        cubre ? 'bg-[#D4AF37]' : 'bg-[#F87171]'
                      }`}
                      style={{ width: `${Math.max(2, Math.round(pctUso))}%` }}
                    />
                  </div>

                  {/* Fila inferior */}
                  <div className="mt-2 flex items-center justify-between text-xs tabular-nums">
                    <span className="text-[#8E82A3]">
                      {cubre ? `Uso: ${pctUso.toFixed(1)}% del stock` : 'Stock insuficiente'}
                    </span>
                    <span
                      className={
                        cubre
                          ? 'font-medium text-[#8E82A3]'
                          : 'font-semibold text-[#F87171]'
                      }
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
        <div className="space-y-3.5 px-5 py-4 sm:px-6 sm:py-5">
          <div className="flex items-center justify-between rounded-xl border border-[#362850] bg-[#221933] px-4 py-3">
            <span className="text-sm text-[#A99EB8]">Masa total a descontar</span>
            <span className="text-2xl font-bold tabular-nums text-[#E5C158]">
              {masaTotalRequerida.toFixed(2)} g
            </span>
          </div>

          <button
            type="button"
            disabled={!todoDisponible}
            onClick={onProcederMezcla}
            className="flex h-[52px] w-full items-center justify-center rounded-xl bg-[#D4AF37] px-5 text-sm font-bold text-[#120C1C] shadow-lg transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-45"
          >
            Proceder a Mezcla y Descontar
          </button>
        </div>
      </div>
    </div>
  );
}
