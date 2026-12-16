'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  BookOpenText,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Minus,
  Pencil,
  Plus,
  Save,
  Trash2,
} from 'lucide-react';
import type { MateriaPrima } from '@/types/database';
import { capitalizarNombre, estaEnStockBajo } from '@/types/database';
import { TagInput } from '@/components/ui/TagInput';
import { TipoInsumoIcon } from './TipoInsumoIcon';

interface MateriaPrimaCardProps {
  mp: MateriaPrima;
  expandido: boolean;
  onToggleExpand: () => void;
  onReponer: () => void;
  onEliminar: () => void;
  onGuardarUmbral: (nuevoUmbral: number) => Promise<void>;
  onGuardarNotasYTags: (notas: string | null, tags: string[]) => Promise<boolean>;
}

function formatearEstratoLimpio(estrato: string): string {
  const e = estrato.toUpperCase();
  if (e.includes('SALIDA')) return 'Salida';
  if (e.includes('CORAZ')) return 'Corazón';
  if (e.includes('FONDO')) return 'Fondo';
  return capitalizarNombre(estrato);
}

export function MateriaPrimaCard({
  mp,
  expandido,
  onToggleExpand,
  onReponer,
  onEliminar,
  onGuardarUmbral,
  onGuardarNotasYTags,
}: MateriaPrimaCardProps) {
  const [umbralStr, setUmbralStr] = useState(Number(mp.stock_minimo).toFixed(1));
  const [guardandoUmbral, setGuardandoUmbral] = useState(false);

  const [editandoBitacora, setEditandoBitacora] = useState(false);
  const [notasDraft, setNotasDraft] = useState(mp.notas ?? '');
  const [tagsDraft, setTagsDraft] = useState<string[]>(mp.tags ?? []);
  const [guardandoBitacora, setGuardandoBitacora] = useState(false);

  const enStockBajo = estaEnStockBajo(mp);
  const stockActual = Number(mp.stock_actual);
  const stockMinimo = Number(mp.stock_minimo);
  const pureza = Number(mp.pureza_concentracion);
  const tipo = mp.tipo_materia_prima || 'Aceite Esencial';
  const familia = (mp.familia_olfativa || '').trim();
  const estrato = (mp.estrato_piramide || '').trim();
  const lote = (mp.numero_lote_proveedor || '').trim();
  const notasActuales = (mp.notas ?? '').trim();
  const tagsActuales = Array.isArray(mp.tags) ? mp.tags : [];
  const tieneBitacora = notasActuales.length > 0 || tagsActuales.length > 0;

  const esSolventeOEnvase =
    tipo.toLowerCase() === 'solvente' ||
    tipo.toLowerCase() === 'antioxidante' ||
    tipo.toLowerCase() === 'envase';

  const subtituloCategoria =
    !esSolventeOEnvase && familia ? `${tipo} · ${familia}` : tipo;

  const aclaracionInferior = estrato
    ? formatearEstratoLimpio(estrato)
    : esSolventeOEnvase && familia
      ? familia
      : '';

  const ajustarUmbral = (delta: number) => {
    const actual = Number.parseFloat(umbralStr);
    const base = Number.isFinite(actual) ? actual : stockMinimo;
    const siguiente = Math.max(0, base + delta);
    setUmbralStr(siguiente.toFixed(1));
  };

  const handleGuardarUmbral = async () => {
    const parsed = Number.parseFloat(umbralStr);
    if (!Number.isFinite(parsed) || parsed < 0) return;
    setGuardandoUmbral(true);
    try {
      await onGuardarUmbral(parsed);
    } finally {
      setGuardandoUmbral(false);
    }
  };

  const abrirEdicionBitacora = () => {
    setNotasDraft(mp.notas ?? '');
    setTagsDraft(Array.isArray(mp.tags) ? mp.tags : []);
    setEditandoBitacora(true);
  };

  const handleGuardarBitacora = async () => {
    setGuardandoBitacora(true);
    try {
      const ok = await onGuardarNotasYTags(notasDraft.trim() || null, tagsDraft);
      if (ok) {
        setEditandoBitacora(false);
      }
    } finally {
      setGuardandoBitacora(false);
    }
  };

  return (
    <article
      className={`rounded-2xl bg-pa-surface transition-all ${
        expandido
          ? 'border-2 border-pa-gold-muted shadow-lg'
          : 'border border-pa-border hover:border-pa-outline'
      }`}
    >
      {/* Cabecera interactiva */}
      <div
        role="button"
        tabIndex={0}
        onClick={onToggleExpand}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onToggleExpand();
          }
        }}
        className="flex cursor-pointer items-center gap-3.5 p-4"
      >
        {/* Ícono de tipo */}
        <div
          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border ${
            enStockBajo
              ? 'border-pa-danger-stroke/60 bg-pa-danger-bg text-pa-danger-text'
              : 'border-pa-gold-muted/40 bg-pa-gold-container text-pa-gold'
          }`}
        >
          <TipoInsumoIcon tipo={tipo} className="h-5 w-5" />
        </div>

        {/* Información central */}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="truncate text-sm font-bold text-pa-text sm:text-base">
              {mp.nombre}
            </h3>
            {expandido && lote && (
              <span className="rounded-md bg-pa-surface-2 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-pa-gold-light">
                {lote}
              </span>
            )}
          </div>

          <p className="mt-0.5 truncate text-xs font-medium text-pa-text-2">
            {subtituloCategoria}
          </p>

          <p className="mt-1 text-xs text-pa-hint">
            <span className="font-semibold text-pa-gold-light">
              {stockActual.toFixed(1)} {mp.unidad_medida || 'g'}
            </span>
            {' · '}Pureza {pureza.toFixed(0)}%
            {aclaracionInferior ? ` · ${aclaracionInferior}` : ''}
          </p>

          {!expandido && tieneBitacora && (
            <p className="mt-1 truncate text-[11px] text-pa-hint/90">
              {tagsActuales.length > 0 && (
                <span className="font-medium text-pa-gold-muted">
                  {tagsActuales
                    .slice(0, 3)
                    .map((t) => `#${t}`)
                    .join(' ')}
                  {notasActuales ? ' · ' : ''}
                </span>
              )}
              {notasActuales && <span>{notasActuales}</span>}
            </p>
          )}

          {(enStockBajo || expandido) && (
            <div className="mt-2 flex flex-wrap items-center gap-2">
              {enStockBajo && (
                <span className="inline-flex items-center gap-1 rounded-full border border-pa-danger-stroke bg-pa-danger-bg px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-pa-danger-text">
                  <AlertTriangle className="h-3 w-3" />
                  {expandido ? 'STOCK CRÍTICO ACTIVO' : 'STOCK BAJO'}
                </span>
              )}
              {expandido && (
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-pa-gold-muted">
                  Ocultar análisis <ChevronUp className="h-3.5 w-3.5" />
                </span>
              )}
            </div>
          )}
        </div>

        {/* Acciones rápidas derecha */}
        <div
          className="flex shrink-0 items-center gap-1.5"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            onClick={onReponer}
            title="Reponer stock"
            aria-label={`Reponer stock de ${mp.nombre}`}
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-pa-gold-muted/60 bg-pa-gold-container text-pa-gold-light transition hover:brightness-110"
          >
            <Plus className="h-4 w-4" />
          </button>

          <Link
            href={`/inventario/${mp.id}/editar`}
            title="Editar materia prima"
            aria-label={`Editar ${mp.nombre}`}
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-pa-border bg-pa-surface-2 text-pa-text-2 transition hover:border-pa-gold-muted hover:text-pa-gold"
          >
            <Pencil className="h-4 w-4" />
          </Link>

          <button
            type="button"
            onClick={onEliminar}
            title="Retirar del boticario"
            aria-label={`Eliminar ${mp.nombre}`}
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-pa-border bg-pa-surface-2 text-pa-text-2 transition hover:border-pa-danger-stroke hover:bg-pa-danger-bg hover:text-pa-danger-text"
          >
            <Trash2 className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={onToggleExpand}
            aria-label={expandido ? 'Contraer análisis' : 'Expandir análisis'}
            className="hidden h-9 w-8 items-center justify-center rounded-xl text-pa-hint transition hover:text-pa-text sm:flex"
          >
            {expandido ? (
              <ChevronUp className="h-4 w-4" />
            ) : (
              <ChevronDown className="h-4 w-4" />
            )}
          </button>
        </div>
      </div>

      {/* Panel desplegable inline (análisis de reserva técnica + umbral) */}
      {expandido && (
        <div className="border-t border-pa-border px-4 pb-4 pt-3.5 space-y-4">
          {/* Diagnóstico de reserva técnica */}
          {enStockBajo ? (
            <div className="flex items-start gap-3 rounded-xl border border-pa-danger-stroke/70 bg-pa-danger-bg p-3.5">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-pa-danger-text" />
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-pa-danger-text">
                  Déficit de Reserva Técnica
                </p>
                <p className="mt-1 text-xs leading-relaxed text-pa-danger-text/90">
                  El stock actual (<strong>{stockActual.toFixed(1)} g</strong>) ha perforado el
                  umbral de seguridad fijado (<strong>{stockMinimo.toFixed(1)} g</strong>).
                </p>
              </div>
            </div>
          ) : (
            <div className="flex items-start gap-3 rounded-xl border border-pa-success-stroke/70 bg-pa-success-bg p-3.5">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-pa-success-text" />
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-pa-success-text">
                  Reserva Técnica Óptima
                </p>
                <p className="mt-1 text-xs leading-relaxed text-pa-success-text/90">
                  Stock saludable: tenés{' '}
                  <strong>{(stockActual - stockMinimo).toFixed(1)} g</strong> de margen por encima
                  del umbral mínimo configurado (<strong>{stockMinimo.toFixed(1)} g</strong>).
                </p>
              </div>
            </div>
          )}

          {/* Control de umbral mínimo inline */}
          <div className="rounded-xl border border-pa-border bg-pa-surface-2 p-3.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-pa-text-2">
                Umbral mínimo de alerta
              </span>
              <span className="text-xs font-bold text-pa-gold-light">
                {Number.isFinite(Number.parseFloat(umbralStr))
                  ? `${Number.parseFloat(umbralStr).toFixed(1)} g`
                  : `${stockMinimo.toFixed(1)} g`}
              </span>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => ajustarUmbral(-5)}
                className="flex h-10 w-10 items-center justify-center rounded-xl border border-pa-border bg-pa-surface text-pa-text transition hover:border-pa-gold"
                aria-label="Restar 5 gramos al umbral"
              >
                <Minus className="h-4 w-4" />
              </button>

              <div className="relative flex-1 min-w-[110px]">
                <input
                  type="number"
                  min={0}
                  step="0.5"
                  value={umbralStr}
                  onChange={(e) => setUmbralStr(e.target.value)}
                  className="pa-input h-10 w-full px-3 pr-8 text-center text-sm font-semibold"
                  aria-label="Umbral mínimo en gramos"
                />
                <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-pa-hint">
                  g
                </span>
              </div>

              <button
                type="button"
                onClick={() => ajustarUmbral(5)}
                className="flex h-10 w-10 items-center justify-center rounded-xl border border-pa-border bg-pa-surface text-pa-text transition hover:border-pa-gold"
                aria-label="Sumar 5 gramos al umbral"
              >
                <Plus className="h-4 w-4" />
              </button>

              <button
                type="button"
                disabled={guardandoUmbral}
                onClick={handleGuardarUmbral}
                className="pa-btn-outline h-10 px-4 text-xs"
              >
                {guardandoUmbral ? 'Guardando...' : 'Guardar Umbral'}
              </button>
            </div>
          </div>

          {/* Bitácora olfativa y palabras clave */}
          <div className="rounded-xl border border-pa-border bg-pa-surface-2 p-3.5">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-pa-text-2">
                <BookOpenText className="h-3.5 w-3.5 text-pa-gold" />
                Notas y palabras clave
              </span>

              {!editandoBitacora && (
                <button
                  type="button"
                  onClick={abrirEdicionBitacora}
                  className="inline-flex items-center gap-1 rounded-lg border border-pa-border bg-pa-surface px-2.5 py-1 text-[11px] font-semibold text-pa-gold-light transition hover:border-pa-gold-muted"
                >
                  <Pencil className="h-3 w-3" />
                  Editar notas y palabras clave
                </button>
              )}
            </div>

            {editandoBitacora ? (
              <div className="mt-3 space-y-3">
                <div>
                  <div className="mb-1 flex items-center justify-between">
                    <label
                      htmlFor={`mp-notas-inline-${mp.id}`}
                      className="text-[11px] font-semibold uppercase tracking-wider text-pa-text-2"
                    >
                      Descripción olfativa / uso
                    </label>
                    <span className="text-[10px] tabular-nums text-pa-hint">
                      {notasDraft.length}/1500
                    </span>
                  </div>
                  <textarea
                    id={`mp-notas-inline-${mp.id}`}
                    rows={3}
                    maxLength={1500}
                    value={notasDraft}
                    onChange={(e) => setNotasDraft(e.target.value)}
                    disabled={guardandoBitacora}
                    placeholder="Ej: Olor a mar salado y ozónico, muy potente, dosificar por debajo del 1%"
                    className="pa-input w-full resize-y px-3 py-2 text-xs leading-relaxed"
                  />
                </div>

                <TagInput
                  id={`mp-tags-inline-${mp.id}`}
                  label="Palabras clave"
                  value={tagsDraft}
                  onChange={setTagsDraft}
                  disabled={guardandoBitacora}
                  placeholder="Ej: mar, salado, verano"
                />

                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    disabled={guardandoBitacora}
                    onClick={() => setEditandoBitacora(false)}
                    className="pa-btn-outline px-3 py-1.5 text-xs font-semibold"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    disabled={guardandoBitacora}
                    onClick={handleGuardarBitacora}
                    className="pa-btn-primary inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs"
                  >
                    <Save className="h-3.5 w-3.5" />
                    {guardandoBitacora ? 'Guardando...' : 'Guardar'}
                  </button>
                </div>
              </div>
            ) : tieneBitacora ? (
              <div className="mt-2.5 space-y-2.5">
                {notasActuales && (
                  <p className="whitespace-pre-line text-xs leading-relaxed text-pa-text-2">
                    {notasActuales}
                  </p>
                )}
                {tagsActuales.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {tagsActuales.map((tag) => (
                      <span
                        key={tag}
                        className="inline-flex items-center rounded-full border border-[#453663] bg-[#2A213D] px-2.5 py-0.5 text-[11px] font-medium text-[#E5C378]"
                      >
                        #{tag}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <p className="mt-2 text-xs text-pa-hint">
                Sin notas ni palabras clave cargadas. Agregá recuerdos olfativos o etiquetas para
                encontrar este insumo al instante.
              </p>
            )}
          </div>

          {/* Pie de tarjeta */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <span className="inline-flex items-center gap-1.5 text-xs text-pa-hint">
              <Clock className="h-3.5 w-3.5 text-pa-gold-muted" />
              Lote: <strong className="text-pa-text-2">{lote || 'Sin lote asignado'}</strong>
            </span>

            <button
              type="button"
              onClick={onReponer}
              className="pa-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs"
            >
              <Plus className="h-3.5 w-3.5" />
              Reponer Lote
            </button>
          </div>
        </div>
      )}
    </article>
  );
}
