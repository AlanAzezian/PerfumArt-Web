'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Check,
  ChevronRight,
  FlaskConical,
  Layers,
  Plus,
  Search,
  X,
} from 'lucide-react';
import type { EstadoLote, LoteProduccion } from '@/types/database';
import {
  calcularDiaMaceracion,
  capitalizarNombre,
  obtenerCategoriaConcentracion,
} from '@/types/database';
import { coincideBusqueda } from '@/lib/search-helpers';
import { usePerfumArtData } from '@/components/providers/PerfumArtDataProvider';

interface LotesClientProps {
  lotes?: LoteProduccion[];
}

type FiltroEstado = 'TODOS' | EstadoLote;

const FILTROS_ESTADO: { id: FiltroEstado; label: string }[] = [
  { id: 'TODOS', label: 'Todos' },
  { id: 'MACERACION', label: 'En Maceración' },
  { id: 'MADURADO', label: 'Madurados' },
  { id: 'EMBOTELLADO', label: 'Embotellados' },
  { id: 'DESCARTADO', label: 'Descartados' },
];

function formatearFechaCorta(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '--/--/--';
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yy = String(d.getFullYear()).slice(-2);
  return `${dd}/${mm}/${yy}`;
}

export function LotesClient({ lotes: lotesProp }: LotesClientProps = {}) {
  const { lotes: lotesCache } = usePerfumArtData();
  const lotes = lotesProp ?? lotesCache;
  const [busqueda, setBusqueda] = useState('');
  const [filtroEstado, setFiltroEstado] = useState<FiltroEstado>('TODOS');

  const metricas = useMemo(() => {
    const activos = lotes.filter((l) => l.estado !== 'DESCARTADO');
    const descartados = lotes.length - activos.length;
    const totalVol = activos.reduce((sum, l) => sum + Number(l.volumen_total_ml), 0);
    const listos = activos.filter(
      (l) => l.estado === 'MADURADO' || l.estado === 'EMBOTELLADO'
    ).length;
    return { activos: activos.length, descartados, totalVol, listos };
  }, [lotes]);

  const lotesFiltrados = useMemo(() => {
    return lotes.filter((lote) => {
      if (filtroEstado !== 'TODOS' && lote.estado !== filtroEstado) return false;
      return coincideBusqueda(busqueda, [
        lote.codigo_lote,
        lote.formula?.nombre,
        lote.notas,
        lote.motivo_descarte,
        ...(lote.tags ?? []),
        lote.formula?.notas,
        ...(lote.formula?.tags ?? []),
      ]);
    });
  }, [lotes, busqueda, filtroEstado]);

  return (
    <div className="space-y-6">
      {/* Cabecera */}
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="pa-overline">CONTROL DE PRODUCCIÓN · TRAZABILIDAD</p>
          <h1 className="mt-1 font-serif text-3xl font-bold text-pa-text">
            Lotes y Maceración
          </h1>
          <p className="mt-1 text-sm text-pa-text-2">
            {metricas.activos} {metricas.activos === 1 ? 'lote activo' : 'lotes activos'} ·{' '}
            {metricas.totalVol.toFixed(0)} ml/g en cuba ·{' '}
            <strong className="text-pa-gold-light">
              {metricas.listos} / {metricas.activos}
            </strong>{' '}
            listos / envasados
            {metricas.descartados > 0 && (
              <>
                {' '}
                ·{' '}
                <span className="text-pa-danger-text">
                  {metricas.descartados}{' '}
                  {metricas.descartados === 1 ? 'descartado' : 'descartados'}
                </span>
              </>
            )}
          </p>
        </div>

        <Link
          href="/calculadora"
          className="pa-btn-primary inline-flex items-center justify-center gap-2 px-5 py-3 text-sm"
        >
          <Plus className="h-4 w-4" />
          Nuevo Lote
        </Link>
      </header>

      {/* Buscador */}
      <div className="relative">
        <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-pa-gold-muted" />
        <input
          type="search"
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
          placeholder="Buscar por código, fórmula, notas de bitácora, motivo o #palabras clave..."
          className="pa-input w-full py-3 pl-11 pr-10 text-sm"
          aria-label="Buscar lotes"
        />
        {busqueda && (
          <button
            type="button"
            onClick={() => setBusqueda('')}
            className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1 text-pa-text-2 hover:text-pa-text"
            aria-label="Limpiar búsqueda"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Filtros de estado */}
      <div className="flex flex-wrap gap-2">
        {FILTROS_ESTADO.map((f) => {
          const activo = filtroEstado === f.id;
          return (
            <button
              key={f.id}
              type="button"
              onClick={() => setFiltroEstado(f.id)}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
                activo
                  ? 'border-pa-gold bg-pa-gold-container text-pa-gold-light'
                  : 'border-pa-border bg-pa-surface text-pa-text-2 hover:border-pa-outline hover:text-pa-text'
              }`}
            >
              {activo && <Check className="h-3.5 w-3.5 text-pa-gold" />}
              {f.label}
            </button>
          );
        })}
      </div>

      {/* Listado de lotes */}
      {lotesFiltrados.length === 0 ? (
        <div className="pa-card flex flex-col items-center justify-center px-6 py-14 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-pa-surface-2 text-pa-gold-muted">
            <Layers className="h-7 w-7" />
          </div>
          <h2 className="mt-4 font-serif text-xl font-bold text-pa-text">
            {lotes.length === 0
              ? 'Todavía no hay lotes en producción'
              : 'No se encontraron lotes con esos filtros'}
          </h2>
          <p className="mt-1 max-w-sm text-sm text-pa-text-2">
            {lotes.length === 0
              ? 'Usá la Calculadora de Dilución para preparar tu primer lote de perfume o acorde.'
              : 'Probá limpiar la búsqueda o cambiar el estado seleccionado.'}
          </p>
          {lotes.length === 0 && (
            <Link
              href="/calculadora"
              className="pa-btn-primary mt-5 inline-flex items-center gap-2 px-5 py-3 text-sm"
            >
              <FlaskConical className="h-4 w-4" />
              Ir a la Calculadora
            </Link>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {lotesFiltrados.map((lote) => {
            const esAcorde = lote.es_acorde || lote.formula?.tipo === 'ACORDE';
            const esDescartado = lote.estado === 'DESCARTADO';
            const diasTotales = esAcorde ? 14 : 35;
            const diaActual = calcularDiaMaceracion(lote.fecha_elaboracion, diasTotales);
            const pctMaceracion = esDescartado
              ? 0
              : lote.estado === 'EMBOTELLADO' || lote.estado === 'MADURADO'
                ? 100
                : Math.min(100, Math.max(3, Math.round((diaActual * 100) / diasTotales)));

            const concPct = Number(lote.concentracion_pct) || 20;
            const catConc = obtenerCategoriaConcentracion(concPct);

            let badgeTexto = '';
            let faseFooter = '';
            let badgeActivo = false;

            if (esDescartado) {
              badgeTexto = 'DESCARTADO';
              faseFooter = lote.motivo_descarte?.trim()
                ? `Motivo: ${lote.motivo_descarte.trim()}`
                : 'Lote descartado · Sin devolución de stock';
            } else if (lote.estado === 'EMBOTELLADO') {
              badgeTexto = esAcorde ? '★ EN INVENTARIO' : '★ EMBOTELLADO';
              faseFooter = esAcorde
                ? 'Maduración finalizada · Disponible para perfumes'
                : 'Proceso finalizado · Lote envasado';
              badgeActivo = true;
            } else if (lote.estado === 'MADURADO') {
              badgeTexto = esAcorde ? '✓ ACORDE MADURADO' : '✓ LISTO PARA EMBOTELLAR';
              faseFooter = esAcorde
                ? 'Concentrado integrado · Listo para formular'
                : 'Maduración completa · Listo para embotellar';
              badgeActivo = true;
            } else {
              badgeTexto = esAcorde
                ? `DÍA ${diaActual} / ${diasTotales} · MADURANDO`
                : `DÍA ${diaActual} / ${diasTotales} · MACERANDO`;
              faseFooter = esAcorde
                ? 'Maduración en concentrado puro (Sin filtrado)'
                : diaActual <= 14
                  ? 'Maceración en frío (Fase 1)'
                  : 'Filtrado y maduración (Fase 2)';
            }

            return (
              <Link
                key={lote.id}
                href={`/lotes/${lote.id}`}
                className={`pa-card block p-5 transition hover:shadow-lg ${
                  esDescartado
                    ? 'border-pa-danger-stroke/40 opacity-90 hover:border-pa-danger-stroke'
                    : 'hover:border-pa-gold-muted'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`text-xs font-bold uppercase tracking-wider ${
                          esDescartado ? 'text-pa-danger-text' : 'text-pa-gold'
                        }`}
                      >
                        {lote.codigo_lote}
                      </span>
                      <span className="text-xs text-pa-hint">
                        · {formatearFechaCorta(lote.fecha_elaboracion)}
                      </span>
                    </div>
                    <h2 className="mt-1 truncate font-serif text-xl font-bold text-pa-text">
                      {capitalizarNombre(lote.formula?.nombre ?? `Fórmula #${lote.id_formula}`)}
                    </h2>
                  </div>

                  <span className="shrink-0 rounded-full border border-pa-border bg-pa-surface-2 px-2.5 py-1 text-[11px] font-bold text-pa-gold-light">
                    {esAcorde ? 'Acorde 100%' : `${catConc.codigo} ${concPct.toFixed(0)}%`}
                  </span>
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="text-pa-text-2">
                    {lote.unidades_producidas}{' '}
                    {lote.unidades_producidas === 1
                      ? esAcorde
                        ? 'lote'
                        : 'unidad'
                      : esAcorde
                        ? 'lotes'
                        : 'unidades'}{' '}
                    ·{' '}
                    <strong className="text-pa-text">
                      {Number(lote.volumen_total_ml).toFixed(1)} {esAcorde ? 'g' : 'ml'}
                    </strong>
                  </span>

                  <span
                    className={`rounded-full px-2.5 py-1 text-[10px] font-bold tracking-wider ${
                      esDescartado
                        ? 'border border-pa-danger-stroke/70 bg-pa-danger-bg text-pa-danger-text'
                        : badgeActivo
                          ? 'bg-pa-gold-container text-pa-gold-light'
                          : 'bg-pa-surface-2 text-pa-gold'
                    }`}
                  >
                    {badgeTexto}
                  </span>
                </div>

                {/* Progreso de maceración */}
                <div className="mt-3.5 h-2 w-full overflow-hidden rounded-full bg-pa-surface-2">
                  <div
                    className={`h-full rounded-full transition-all ${
                      esDescartado ? 'bg-pa-danger-stroke/70' : 'bg-pa-gold'
                    }`}
                    style={{ width: `${esDescartado ? 100 : pctMaceracion}%` }}
                  />
                </div>

                <div className="mt-2 flex items-center justify-between gap-2 text-[11px]">
                  <span
                    className={`truncate ${
                      esDescartado ? 'text-pa-danger-text/90' : 'text-pa-text-2'
                    }`}
                  >
                    {faseFooter}
                  </span>
                  <span
                    className={`inline-flex shrink-0 items-center gap-0.5 font-bold ${
                      esDescartado ? 'text-pa-danger-text' : 'text-pa-gold-light'
                    }`}
                  >
                    {esDescartado ? 'Ver detalle' : `${pctMaceracion}% completado`}
                    <ChevronRight className="h-3.5 w-3.5" />
                  </span>
                </div>

                {((lote.tags && lote.tags.length > 0) ||
                  (lote.notas && lote.notas.trim().length > 0)) && (
                  <div className="mt-2.5 flex items-center gap-1.5 overflow-hidden border-t border-pa-border/50 pt-2">
                    {(lote.tags ?? []).slice(0, 2).map((tag) => (
                      <span
                        key={tag}
                        className="shrink-0 rounded-full border border-[#453663] bg-[#2A213D] px-2 py-0.5 text-[10px] font-medium text-[#E5C378]"
                      >
                        #{tag}
                      </span>
                    ))}
                    {lote.notas && lote.notas.trim().length > 0 && (
                      <span className="truncate text-[11px] text-pa-hint">
                        {lote.notas.trim()}
                      </span>
                    )}
                  </div>
                )}
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
