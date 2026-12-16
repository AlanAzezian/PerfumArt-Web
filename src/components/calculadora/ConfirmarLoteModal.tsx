'use client';

import { useEffect } from 'react';
import { ArrowRight, Check, FlaskConical, X } from 'lucide-react';

export type EstadoInicialLote = 'MACERACION' | 'EMBOTELLADO';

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
  estadoInicial: EstadoInicialLote;
  onEstadoInicialChange: (estado: EstadoInicialLote) => void;
  acordeIncorporado?: boolean;
  guardando: boolean;
  creadoExitosamente: boolean;
  error: string | null;
  onClose: () => void;
  onConfirm: () => void;
  onVerLotes: () => void;
}

function formatearMedida(valor: number): string {
  return Number.isInteger(valor) ? valor.toFixed(0) : valor.toFixed(1);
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
  estadoInicial,
  onEstadoInicialChange,
  acordeIncorporado = false,
  guardando,
  creadoExitosamente,
  error,
  onClose,
  onConfirm,
  onVerLotes,
}: ConfirmarLoteModalProps) {
  useEffect(() => {
    if (!abierto || guardando) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [abierto, guardando, onClose]);

  if (!abierto) return null;

  const pesoNetoTotal = gramosEsencia + gramosSolvente;
  const pctPesoEsencia =
    pesoNetoTotal > 0 ? (gramosEsencia / pesoNetoTotal) * 100 : 100;
  const pctPesoSolvente = 100 - pctPesoEsencia;

  const volUnidadFmt = formatearMedida(volumenUnidad);
  const volTotalFmt = formatearMedida(volumenTotal);

  const resumenProduccion = esAcorde
    ? `${unidades} lote(s) de ${volUnidadFmt} g · ${volTotalFmt} g totales (Acorde puro 100%)`
    : `${unidades} unidad(es) de ${volUnidadFmt} ml (${categoriaCodigo}) · ${volTotalFmt} ml totales`;

  const subtituloExito =
    estadoInicial === 'EMBOTELLADO'
      ? acordeIncorporado || esAcorde
        ? 'Stock descontado del boticario · Registrado como embotellado · Acorde incorporado al inventario'
        : 'Stock descontado del boticario · Registrado como embotellado'
      : 'Stock descontado del boticario · Maceración iniciada';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="titulo-confirmar-lote"
      onClick={() => {
        if (!guardando) onClose();
      }}
    >
      <div
        className={`w-full max-w-md rounded-2xl p-6 shadow-2xl transition-all ${
          creadoExitosamente
            ? 'border border-[#3A2D54] bg-[#1B1429]'
            : 'border border-pa-gold-muted bg-pa-dialog'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {creadoExitosamente ? (
          /* Estado de éxito Dark Luxury */
          <div className="relative text-center">
            <button
              type="button"
              onClick={onClose}
              className="absolute right-0 top-0 flex h-9 w-9 items-center justify-center rounded-full bg-[#2B2140] text-[#A99EB8] transition hover:bg-[#362A4F] hover:text-white"
              aria-label="Cerrar"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="mx-auto mt-2 flex h-16 w-16 items-center justify-center rounded-full border border-[#6B5A2E] bg-[#352C1B] text-[#E5C158] shadow-inner">
              <Check className="h-8 w-8 stroke-[2.5]" />
            </div>

            <p className="mt-5 text-[11px] font-bold uppercase tracking-[0.16em] text-[#D4AF37]">
              PRODUCCIÓN REGISTRADA
            </p>
            <h2
              id="titulo-confirmar-lote"
              className="mt-1 font-serif text-3xl font-bold tracking-tight text-[#F5F0FA]"
            >
              ¡Lote creado con éxito!
            </h2>

            {/* Badge de código y resumen de producción */}
            <div className="mt-5 rounded-xl border border-[#362850] bg-[#221933] p-4">
              <span className="inline-flex items-center rounded-full border border-[#6B5A2E] bg-[#352C1B]/90 px-3 py-1 text-xs font-bold tracking-wider text-[#E5C158] tabular-nums">
                {codigoLote}
              </span>
              <p className="mt-2.5 text-sm font-bold text-white">
                «{nombreFormula}»
              </p>
              <p className="mt-1 text-xs text-[#C4B8D9]">{resumenProduccion}</p>
            </div>

            <p className="mt-4 text-xs font-medium text-[#A99EB8]">
              {subtituloExito}
            </p>

            {/* Acciones */}
            <div className="mt-6 space-y-2.5">
              <button
                type="button"
                onClick={onVerLotes}
                className="flex h-[50px] w-full items-center justify-center gap-2 rounded-xl bg-[#D4AF37] px-5 text-sm font-bold text-[#120C1C] shadow-lg transition hover:brightness-105"
              >
                Ver en Lotes y Maceración
                <ArrowRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={onClose}
                className="flex h-[46px] w-full items-center justify-center rounded-xl border border-[#3A2D54] bg-transparent px-5 text-xs font-semibold text-[#C4B8D9] transition hover:bg-[#2B2140]/60 hover:text-white"
              >
                Seguir en la Calculadora
              </button>
            </div>
          </div>
        ) : (
          /* Estado de confirmación previa */
          <>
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
                disabled={guardando}
                onClick={onClose}
                className="rounded-xl p-2 text-pa-text-2 hover:bg-pa-surface-2 hover:text-pa-text disabled:opacity-40"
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
                  ? `${unidades} lote(s) de ${volUnidadFmt} g (Acorde puro 100%)`
                  : `${unidades} unidad(es) de ${volUnidadFmt} ml (${categoriaCodigo})`}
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
                    {esAcorde ? '/ Producción' : `/ ${volTotalFmt} ml`}
                  </span>
                </span>
              </div>
            </div>

            {/* Selector compacto de estado inicial */}
            <div className="mt-3.5 rounded-xl border border-pa-border bg-pa-surface p-3">
              <p className="mb-2 text-[10px] font-bold uppercase tracking-wider text-pa-gold-muted">
                Estado inicial del lote
              </p>
              <div
                className="grid grid-cols-1 gap-1.5"
                role="radiogroup"
                aria-label="Estado inicial del lote"
              >
                <label
                  className={`flex cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-2 text-xs transition ${
                    estadoInicial === 'MACERACION'
                      ? 'border-pa-gold bg-pa-gold-container/70 text-pa-gold-light'
                      : 'border-transparent bg-pa-surface-2/60 text-pa-text-2 hover:border-pa-border hover:text-pa-text'
                  }`}
                >
                  <input
                    type="radio"
                    name="estado-inicial-lote"
                    value="MACERACION"
                    checked={estadoInicial === 'MACERACION'}
                    disabled={guardando}
                    onChange={() => onEstadoInicialChange('MACERACION')}
                    className="h-3.5 w-3.5 accent-pa-gold"
                  />
                  <span className="font-semibold">Iniciar Maceración</span>
                </label>

                <label
                  className={`flex cursor-pointer items-start gap-2.5 rounded-lg border px-3 py-2 text-xs transition ${
                    estadoInicial === 'EMBOTELLADO'
                      ? 'border-pa-gold bg-pa-gold-container/70 text-pa-gold-light'
                      : 'border-transparent bg-pa-surface-2/60 text-pa-text-2 hover:border-pa-border hover:text-pa-text'
                  }`}
                >
                  <input
                    type="radio"
                    name="estado-inicial-lote"
                    value="EMBOTELLADO"
                    checked={estadoInicial === 'EMBOTELLADO'}
                    disabled={guardando}
                    onChange={() => onEstadoInicialChange('EMBOTELLADO')}
                    className="mt-0.5 h-3.5 w-3.5 accent-pa-gold"
                  />
                  <span className="min-w-0">
                    <span className="block font-semibold">
                      Registrar ya embotellado (saltar maceración)
                    </span>
                    <span className="mt-0.5 block text-[11px] font-normal text-pa-hint">
                      {esAcorde
                        ? 'Útil para acordes ya madurados · Se acreditará directo al inventario'
                        : 'Útil para muestras rápidas o lotes ya macerados'}
                    </span>
                  </span>
                </label>
              </div>
            </div>

            <p className="mt-3 text-[11px] leading-relaxed text-pa-hint">
              {estadoInicial === 'EMBOTELLADO' ? (
                <>
                  Al confirmar se registrará el lote directamente como{' '}
                  <strong>EMBOTELLADO</strong> y se descontarán atómicamente los gramos de
                  cada materia prima del inventario.
                  {esAcorde &&
                    ' Además, el acorde se incorporará automáticamente a tu boticario.'}
                </>
              ) : (
                <>
                  Al confirmar se registrará el lote en estado <strong>MACERACION</strong> y
                  se descontarán atómicamente los gramos de cada materia prima del inventario.
                </>
              )}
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
          </>
        )}
      </div>
    </div>
  );
}
