'use client';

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
  if (!abierto) return null;

  const totalItems = items.length;
  const itemsCubiertos = items.filter((it) => it.disponible >= it.requerido).length;
  const todoDisponible = totalItems > 0 && itemsCubiertos === totalItems;
  const masaTotalRequerida = items.reduce((sum, it) => sum + it.requerido, 0);
  const unidadTexto = esAcorde ? 'g de acorde' : 'ml';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="titulo-modal-verificacion-stock"
      onClick={onClose}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-lg flex-col rounded-3xl border border-pa-gold-muted bg-pa-dialog shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Cabecera */}
        <div className="flex items-start justify-between gap-3 border-b border-pa-border p-5 sm:p-6">
          <div>
            <p className="pa-overline">VERIFICACIÓN DE BOTICARIO</p>
            <h2
              id="titulo-modal-verificacion-stock"
              className="mt-1 font-serif text-2xl font-bold text-pa-text"
            >
              {todoDisponible ? 'Inventario Suficiente' : 'Stock Insuficiente'}
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-pa-text-2">
              {todoDisponible
                ? `Todos los insumos cuentan con existencias verificadas para preparar el lote seleccionado de ${volumenTotal.toFixed(1)} ${unidadTexto}.`
                : `Algunos insumos no alcanzan el pesaje requerido para preparar el lote seleccionado de ${volumenTotal.toFixed(1)} ${unidadTexto}.`}
            </p>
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

        {/* Badge global de estado */}
        <div className="px-5 pt-4 sm:px-6">
          <div
            className={`flex flex-wrap items-center justify-between gap-2 rounded-2xl border px-4 py-3 ${
              todoDisponible
                ? 'border-pa-success-stroke bg-pa-success-bg'
                : 'border-pa-danger-stroke bg-pa-danger-bg'
            }`}
          >
            <span
              className={`inline-flex items-center gap-2 text-xs font-bold ${
                todoDisponible ? 'text-pa-success-text' : 'text-pa-danger-text'
              }`}
            >
              {todoDisponible ? (
                <CheckCircle2 className="h-4 w-4" />
              ) : (
                <AlertTriangle className="h-4 w-4" />
              )}
              {todoDisponible ? 'Stock 100% Cubierto' : 'Faltante en Boticario'}
            </span>
            <span
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                todoDisponible
                  ? 'bg-black/25 text-pa-success-text'
                  : 'bg-black/25 text-pa-danger-text'
              }`}
            >
              {itemsCubiertos} de {totalItems} Insumos
            </span>
          </div>
        </div>

        {/* Lista scrollable de insumos */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3 sm:px-6">
          {items.map((item) => {
            const cubre = item.disponible >= item.requerido;
            const pctUso =
              item.disponible > 0
                ? Math.min(100, (item.requerido / item.disponible) * 100)
                : 100;
            const resta = item.disponible - item.requerido;

            return (
              <div
                key={item.key}
                className="rounded-2xl border border-pa-border bg-pa-surface p-3.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span
                      className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                        cubre
                          ? 'bg-pa-success-bg text-pa-success-text'
                          : 'bg-pa-danger-bg text-pa-danger-text'
                      }`}
                    >
                      {cubre ? <Check className="h-3.5 w-3.5" /> : '!'}
                    </span>
                    <p className="truncate text-sm font-bold text-pa-text">
                      {item.nombre}
                    </p>
                  </div>

                  <p className="shrink-0 text-right text-xs">
                    <strong
                      className={cubre ? 'text-pa-gold-light' : 'text-pa-danger-text'}
                    >
                      {item.requerido.toFixed(2)} g
                    </strong>{' '}
                    <span className="text-pa-hint">
                      / {item.disponible.toFixed(1)} g
                    </span>
                  </p>
                </div>

                {/* Micro barra de consumo relativo */}
                <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-pa-surface-2">
                  <div
                    className={`h-full rounded-full ${
                      cubre ? 'bg-pa-gold' : 'bg-pa-danger-stroke'
                    }`}
                    style={{ width: `${Math.max(2, Math.round(pctUso))}%` }}
                  />
                </div>

                <div className="mt-1.5 flex items-center justify-between text-[11px]">
                  <span className="text-pa-hint">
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

        {/* Footer */}
        <div className="border-t border-pa-border p-5 sm:p-6 space-y-3">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold uppercase tracking-wider text-pa-text-2">
              Masa total a descontar
            </span>
            <span className="text-base font-bold text-pa-gold-light">
              {masaTotalRequerida.toFixed(2)} g
            </span>
          </div>

          <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={onClose}
              className="pa-btn-outline px-4 py-3 text-xs font-bold"
            >
              Revisar Concentraciones
            </button>
            <button
              type="button"
              disabled={!todoDisponible}
              onClick={onProcederMezcla}
              className="pa-btn-primary px-5 py-3 text-xs font-bold"
            >
              Proceder a Mezcla y Descontar
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
