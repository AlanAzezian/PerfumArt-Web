'use client';

import { FlaskConical, X } from 'lucide-react';

interface ConfirmarLoteModalProps {
  abierto: boolean;
  codigoLote: string;
  nombreFormula: string;
  esAcorde: boolean;
  unidades: number;
  volumenUnidad: number;
  categoriaCodigo: string;
  gramosEsencia: number;
  nombreSolvente: string;
  gramosSolvente: number;
  mlSolvente: number;
  volumenTotal: number;
  guardando: boolean;
  error: string | null;
  onClose: () => void;
  onConfirm: () => void;
}

export function ConfirmarLoteModal({
  abierto,
  codigoLote,
  nombreFormula,
  esAcorde,
  unidades,
  volumenUnidad,
  categoriaCodigo,
  gramosEsencia,
  nombreSolvente,
  gramosSolvente,
  mlSolvente,
  volumenTotal,
  guardando,
  error,
  onClose,
  onConfirm,
}: ConfirmarLoteModalProps) {
  if (!abierto) return null;

  const pesoNetoTotal = gramosEsencia + gramosSolvente;
  const pctPesoEsencia =
    pesoNetoTotal > 0 ? (gramosEsencia / pesoNetoTotal) * 100 : 100;
  const pctPesoSolvente = 100 - pctPesoEsencia;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="titulo-confirmar-lote"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-3xl border border-pa-gold-muted bg-pa-dialog p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-pa-gold-container text-pa-gold">
              <FlaskConical className="h-5 w-5" />
            </div>
            <div>
              <p className="pa-overline">ORDEN DE PRODUCCIÓN · {codigoLote}</p>
              <h2
                id="titulo-confirmar-lote"
                className="font-serif text-2xl font-bold text-pa-text"
              >
                Confirmar Lote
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

        <div className="mt-4 rounded-2xl border border-pa-border bg-pa-surface p-4 text-center">
          <p className="text-sm font-bold uppercase tracking-wider text-pa-gold-light">
            «{nombreFormula}»
          </p>
          <p className="mt-1 text-xs text-pa-text-2">
            {esAcorde
              ? `${unidades} lote(s) de ${volumenUnidad.toFixed(0)} g (Acorde puro 100%)`
              : `${unidades} unidad(es) de ${volumenUnidad.toFixed(0)} ml (${categoriaCodigo})`}
          </p>
        </div>

        <div className="mt-4 space-y-2.5 text-xs">
          <div className="flex items-center justify-between rounded-xl bg-pa-surface-2 px-3.5 py-2.5">
            <div>
              <p className="font-semibold text-pa-text">
                {esAcorde ? 'Concentrado de Acorde' : 'Esencia / Concentrado'}
              </p>
              <p className="text-[11px] text-pa-hint">
                {pctPesoEsencia.toFixed(1)} % p/p
              </p>
            </div>
            <strong className="text-sm text-pa-gold-light">
              {gramosEsencia.toFixed(2)} g
            </strong>
          </div>

          <div className="flex items-center justify-between rounded-xl bg-pa-surface-2 px-3.5 py-2.5">
            <div className="min-w-0 pr-2">
              <p className="truncate font-semibold text-pa-text">{nombreSolvente}</p>
              <p className="text-[11px] text-pa-hint">
                {esAcorde
                  ? 'No aplica'
                  : `${mlSolvente.toFixed(1)} ml (${pctPesoSolvente.toFixed(1)}%)`}
              </p>
            </div>
            <strong className="shrink-0 text-sm text-pa-text">
              {esAcorde ? '0.00 g' : `${gramosSolvente.toFixed(2)} g`}
            </strong>
          </div>

          <div className="flex items-center justify-between rounded-xl border border-pa-gold-muted/50 bg-pa-gold-container/50 px-3.5 py-3">
            <span className="font-bold uppercase tracking-wider text-pa-text">
              Peso neto total
            </span>
            <span className="text-right">
              <strong className="text-base text-pa-gold-light">
                {pesoNetoTotal.toFixed(2)} g
              </strong>{' '}
              <span className="text-pa-text-2">
                {esAcorde ? '/ Producción' : `/ ${volumenTotal.toFixed(0)} ml`}
              </span>
            </span>
          </div>
        </div>

        <p className="mt-3 text-[11px] leading-relaxed text-pa-hint">
          Al confirmar se registrará el lote en estado <strong>MACERACION</strong> y se
          descontarán atómicamente los gramos de cada materia prima del inventario.
        </p>

        {error && (
          <div className="mt-3 rounded-xl border border-pa-danger-stroke bg-pa-danger-bg px-3.5 py-2.5 text-xs font-medium text-pa-danger-text">
            {error}
          </div>
        )}

        <div className="mt-5 flex items-center justify-end gap-3">
          <button
            type="button"
            disabled={guardando}
            onClick={onClose}
            className="pa-btn-outline px-4 py-2.5 text-xs font-bold"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={guardando}
            onClick={onConfirm}
            className="pa-btn-primary px-5 py-2.5 text-xs font-bold"
          >
            {guardando ? 'Registrando...' : 'Guardar y Descontar Stock'}
          </button>
        </div>
      </div>
    </div>
  );
}
