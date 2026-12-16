'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Calendar,
  CalendarCheck,
  Check,
  CheckCircle2,
  FlaskConical,
  Hourglass,
  Layers,
  Plus,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import type { EstadoLote, FormulaCompleta, LoteProduccion } from '@/types/database';
import {
  capitalizarNombre,
  estaEnStockBajo,
  obtenerCategoriaConcentracion,
} from '@/types/database';
import { coincideBusqueda } from '@/lib/search-helpers';
import { usePerfumArtData } from '@/components/providers/PerfumArtDataProvider';
import { ProbetaMaceracion } from './ProbetaMaceracion';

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

const MESES_ES = [
  'Ene',
  'Feb',
  'Mar',
  'Abr',
  'May',
  'Jun',
  'Jul',
  'Ago',
  'Sep',
  'Oct',
  'Nov',
  'Dic',
] as const;

const MS_POR_DIA = 1000 * 60 * 60 * 24;

function formatearFechaLarga(fecha: Date): string {
  if (Number.isNaN(fecha.getTime())) return '—';
  const dd = String(fecha.getDate()).padStart(2, '0');
  const mes = MESES_ES[fecha.getMonth()];
  const yyyy = fecha.getFullYear();
  return `${dd} ${mes} ${yyyy}`;
}

function formatearFechaDesdeIso(iso: string, sumarDias = 0): string {
  const base = new Date(iso);
  if (Number.isNaN(base.getTime())) return '—';
  const destino = new Date(base.getTime() + sumarDias * MS_POR_DIA);
  return formatearFechaLarga(destino);
}

function calcularPorcentajeMaceracion(
  lote: LoteProduccion,
  diasTotales: number,
  ahoraMs: number | null
): number {
  if (lote.estado === 'DESCARTADO') return 0;
  if (lote.estado === 'MADURADO' || lote.estado === 'EMBOTELLADO') return 100;
  if (ahoraMs === null) return 0;

  const inicio = new Date(lote.fecha_elaboracion).getTime();
  if (Number.isNaN(inicio)) return 0;

  const diffMs = Math.max(0, ahoraMs - inicio);
  const diasTranscurridos = Math.floor(diffMs / MS_POR_DIA);
  const diaActual = Math.min(diasTotales, diasTranscurridos + 1);
  return Math.min(100, Math.max(1, Math.round((diaActual * 100) / diasTotales)));
}

function formatearVolumen(valor: number): string {
  const num = Number(valor);
  if (!Number.isFinite(num)) return '0';
  return Number.isInteger(num) ? String(num) : num.toFixed(1);
}

export function LotesClient({ lotes: lotesProp }: LotesClientProps = {}) {
  const {
    lotes: lotesCache,
    materiasPrimas,
    formulas,
    familiasOlfativas,
  } = usePerfumArtData();
  const lotes = lotesProp ?? lotesCache;

  const [busqueda, setBusqueda] = useState('');
  const [filtroEstado, setFiltroEstado] = useState<FiltroEstado>('TODOS');
  // Calculamos el timestamp actual solo en el cliente para evitar Date.now() durante prerender
  const [ahoraMs, setAhoraMs] = useState<number | null>(null);

  useEffect(() => {
    const raf = window.requestAnimationFrame(() => {
      setAhoraMs(Date.now());
    });
    return () => window.cancelAnimationFrame(raf);
  }, []);

  const familiasPorId = useMemo(() => {
    const map = new Map<number, string>();
    for (const fam of familiasOlfativas) {
      map.set(fam.id, fam.nombre);
    }
    return map;
  }, [familiasOlfativas]);

  const formulasPorId = useMemo(() => {
    const map = new Map<number, FormulaCompleta>();
    for (const f of formulas) {
      map.set(f.id, f);
    }
    return map;
  }, [formulas]);

  const lotesEnriquecidos = useMemo(() => {
    return lotes.map((lote) => {
      const esAcorde = lote.es_acorde || lote.formula?.tipo === 'ACORDE';
      const diasTotales = esAcorde ? 14 : 35;
      const porcentaje = calcularPorcentajeMaceracion(lote, diasTotales, ahoraMs);
      const estaListo =
        lote.estado === 'MADURADO' ||
        (lote.estado === 'MACERACION' && porcentaje >= 100);
      const formulaCompleta = formulasPorId.get(lote.id_formula);
      const familiaNombre = formulaCompleta
        ? familiasPorId.get(formulaCompleta.id_familia) ?? null
        : null;

      return {
        lote,
        esAcorde,
        diasTotales,
        porcentaje,
        estaListo,
        formulaCompleta,
        familiaNombre,
      };
    });
  }, [lotes, ahoraMs, formulasPorId, familiasPorId]);

  const kpis = useMemo(() => {
    let enMaceracionCount = 0;
    let enMaceracionVol = 0;
    let listosParaEmbotellar = 0;

    for (const item of lotesEnriquecidos) {
      if (item.lote.estado === 'MACERACION') {
        enMaceracionCount += 1;
        enMaceracionVol += Number(item.lote.volumen_total_ml) || 0;
      }
      if (item.estaListo) {
        listosParaEmbotellar += 1;
      }
    }

    const stockCritico = materiasPrimas.filter((mp) => estaEnStockBajo(mp)).length;
    const totalPerfumes = formulas.filter((f) => f.tipo === 'PERFUME').length;
    const totalAcordes = formulas.filter((f) => f.tipo === 'ACORDE').length;

    return {
      enMaceracionCount,
      enMaceracionVol,
      listosParaEmbotellar,
      stockCritico,
      totalPerfumes,
      totalAcordes,
    };
  }, [lotesEnriquecidos, materiasPrimas, formulas]);

  const lotesFiltrados = useMemo(() => {
    return lotesEnriquecidos.filter(({ lote, estaListo, formulaCompleta, familiaNombre }) => {
      if (filtroEstado === 'MADURADO') {
        if (!estaListo) return false;
      } else if (filtroEstado !== 'TODOS' && lote.estado !== filtroEstado) {
        return false;
      }

      return coincideBusqueda(busqueda, [
        lote.codigo_lote,
        lote.formula?.nombre,
        formulaCompleta?.nombre,
        familiaNombre,
        lote.notas,
        lote.motivo_descarte,
        ...(lote.tags ?? []),
        lote.formula?.notas,
        ...(lote.formula?.tags ?? []),
        ...(formulaCompleta?.tags ?? []),
      ]);
    });
  }, [lotesEnriquecidos, busqueda, filtroEstado]);

  return (
    <div className="space-y-6">
      {/* 1. Cabecera con acciones rápidas */}
      <header className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="pa-overline">PANEL DEL ATELIER · CONTROL DE PRODUCCIÓN</p>
          <h1 className="mt-1 font-serif text-3xl font-bold tracking-tight text-pa-text sm:text-4xl">
            Lotes y Maceración
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            href="/formulacion/nueva?tipo=PERFUME"
            className="inline-flex items-center justify-center gap-1.5 rounded-full border border-pa-border bg-pa-surface px-4 py-2.5 text-xs font-semibold text-pa-text transition hover:border-pa-gold-muted hover:text-pa-gold-light"
          >
            <Plus className="h-3.5 w-3.5 text-pa-gold" />
            Perfume
          </Link>
          <Link
            href="/formulacion/nueva?tipo=ACORDE"
            className="inline-flex items-center justify-center gap-1.5 rounded-full border border-pa-border bg-pa-surface px-4 py-2.5 text-xs font-semibold text-pa-text transition hover:border-pa-gold-muted hover:text-pa-gold-light"
          >
            <Plus className="h-3.5 w-3.5 text-pa-gold" />
            Acorde
          </Link>
          <Link
            href="/calculadora"
            className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[#D4AF37] px-5 py-2.5 text-xs font-semibold text-[#120C1C] shadow-sm transition hover:brightness-110 active:scale-[0.99]"
          >
            <Plus className="h-3.5 w-3.5 stroke-[2.5]" />
            Nuevo Lote
          </Link>
        </div>
      </header>

      {/* 2. Fila de 4 Tarjetas KPI */}
      <section
        aria-label="Indicadores del atelier"
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
      >
        {/* KPI 1: En Maceración */}
        <button
          type="button"
          onClick={() =>
            setFiltroEstado((prev) => (prev === 'MACERACION' ? 'TODOS' : 'MACERACION'))
          }
          className={`pa-card group flex flex-col justify-between p-5 text-left transition hover:border-pa-gold-muted ${
            filtroEstado === 'MACERACION'
              ? 'border-pa-gold ring-1 ring-pa-gold/40'
              : ''
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-pa-text-2">En Maceración</span>
            <span className="flex h-8 w-8 items-center justify-center rounded-full border border-pa-gold-muted/40 bg-pa-gold-container text-pa-gold">
              <Hourglass className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-3">
            <p className="text-2xl font-bold tracking-tight text-pa-text tabular-nums">
              {kpis.enMaceracionCount}{' '}
              <span className="text-base font-semibold text-pa-text-2">
                {kpis.enMaceracionCount === 1 ? 'lote' : 'lotes'}
              </span>
            </p>
            <p className="mt-1 text-xs text-pa-text-2 tabular-nums">
              {Math.round(kpis.enMaceracionVol)} ml en cuba
            </p>
          </div>
        </button>

        {/* KPI 2: Listos para Embotellar */}
        <button
          type="button"
          onClick={() =>
            setFiltroEstado((prev) => (prev === 'MADURADO' ? 'TODOS' : 'MADURADO'))
          }
          className={`pa-card group flex flex-col justify-between p-5 text-left transition hover:border-pa-success-stroke ${
            filtroEstado === 'MADURADO'
              ? 'border-pa-success-stroke ring-1 ring-pa-success-stroke/40'
              : ''
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-pa-text-2">
              Listos para Embotellar
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-full border border-pa-success-stroke/50 bg-pa-success-bg text-pa-success-text">
              <CheckCircle2 className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-3">
            <p className="text-2xl font-bold tracking-tight text-pa-success-text tabular-nums">
              {kpis.listosParaEmbotellar}{' '}
              <span className="text-base font-semibold opacity-85">
                {kpis.listosParaEmbotellar === 1 ? 'lote' : 'lotes'}
              </span>
            </p>
            <p className="mt-1 text-xs text-pa-text-2">Cumplieron su ciclo</p>
          </div>
        </button>

        {/* KPI 3: Stock Crítico */}
        <Link
          href="/inventario?criticos=1"
          className="pa-card group flex flex-col justify-between p-5 text-left transition hover:border-pa-gold-muted"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-pa-text-2">Stock Crítico</span>
            {kpis.stockCritico > 0 ? (
              <span className="rounded-full border border-pa-danger-stroke/70 bg-pa-danger-bg px-2.5 py-0.5 text-[11px] font-bold text-pa-danger-text">
                Alerta
              </span>
            ) : (
              <span className="rounded-full border border-pa-success-stroke/60 bg-pa-success-bg px-2.5 py-0.5 text-[11px] font-bold text-pa-success-text">
                Óptimo
              </span>
            )}
          </div>
          <div className="mt-3">
            <p
              className={`text-2xl font-bold tracking-tight tabular-nums ${
                kpis.stockCritico > 0 ? 'text-pa-danger-text' : 'text-pa-success-text'
              }`}
            >
              {kpis.stockCritico}{' '}
              <span className="text-base font-semibold opacity-85">
                {kpis.stockCritico === 1 ? 'insumo' : 'insumos'}
              </span>
            </p>
            <p className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-pa-gold-light transition group-hover:translate-x-0.5">
              Ver en inventario
              <ArrowRight className="h-3 w-3" />
            </p>
          </div>
        </Link>

        {/* KPI 4: Biblioteca Activa */}
        <Link
          href="/formulacion"
          className="pa-card group flex flex-col justify-between p-5 text-left transition hover:border-pa-gold-muted"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-pa-text-2">
              Biblioteca Activa
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-full border border-pa-gold-muted/40 bg-pa-gold-container text-pa-gold">
              <Sparkles className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-3">
            <p className="text-2xl font-bold tracking-tight text-pa-text tabular-nums">
              {kpis.totalPerfumes}{' '}
              <span className="text-base font-semibold text-pa-text-2">
                {kpis.totalPerfumes === 1 ? 'Perfume' : 'Perfumes'}
              </span>
            </p>
            <p className="mt-1 text-xs text-pa-text-2 tabular-nums">
              {kpis.totalAcordes} {kpis.totalAcordes === 1 ? 'Acorde' : 'Acordes'}
            </p>
          </div>
        </Link>
      </section>

      {/* 3. Barra de búsqueda y filtros */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="relative flex-1 lg:max-w-md">
          <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-pa-gold-muted" />
          <input
            type="search"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Buscar por lote, perfume, nota o palabra clave..."
            className="pa-input w-full rounded-full py-2.5 pl-11 pr-10 text-sm"
            aria-label="Buscar lotes"
          />
          {busqueda && (
            <button
              type="button"
              onClick={() => setBusqueda('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-1 text-pa-text-2 hover:text-pa-text"
              aria-label="Limpiar búsqueda"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {FILTROS_ESTADO.map((f) => {
            const activo = filtroEstado === f.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => setFiltroEstado(f.id)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
                  activo
                    ? 'border-pa-gold-muted bg-pa-gold-container text-pa-gold-light'
                    : 'border-pa-border bg-pa-surface text-pa-text-2 hover:border-pa-outline hover:text-pa-text'
                }`}
              >
                {activo && <Check className="h-3.5 w-3.5 text-pa-gold" />}
                {f.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* 4. Grilla de Tarjetas de Lotes */}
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
          {lotes.length === 0 ? (
            <Link
              href="/calculadora"
              className="mt-5 inline-flex items-center gap-2 rounded-full bg-[#D4AF37] px-5 py-2.5 text-sm font-semibold text-[#120C1C] transition hover:brightness-110"
            >
              <FlaskConical className="h-4 w-4" />
              Ir a la Calculadora
            </Link>
          ) : (
            <button
              type="button"
              onClick={() => {
                setBusqueda('');
                setFiltroEstado('TODOS');
              }}
              className="mt-5 inline-flex items-center gap-1.5 rounded-full border border-pa-border bg-pa-surface-2 px-4 py-2 text-xs font-semibold text-pa-gold-light transition hover:border-pa-gold-muted"
            >
              Mostrar todos los lotes
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {lotesFiltrados.map(
            ({
              lote,
              esAcorde,
              diasTotales,
              porcentaje,
              estaListo,
              formulaCompleta,
              familiaNombre,
            }) => {
              const esDescartado = lote.estado === 'DESCARTADO';
              const esEmbotellado = lote.estado === 'EMBOTELLADO';
              const concPct = Number(lote.concentracion_pct) || 20;
              const catConc = obtenerCategoriaConcentracion(concPct);
              const etiquetaConc = esAcorde
                ? 'Acorde 100%'
                : `${catConc.codigo === 'Parfum' ? 'Extrait' : catConc.codigo} ${concPct.toFixed(0)}%`;

              const tagsVisiblesFuente =
                lote.tags && lote.tags.length > 0
                  ? lote.tags
                  : lote.formula?.tags && lote.formula.tags.length > 0
                    ? lote.formula.tags
                    : formulaCompleta?.tags ?? [];
              const tagsMostrar = tagsVisiblesFuente.slice(0, 2);
              const tagsRestantes = Math.max(0, tagsVisiblesFuente.length - 2);

              const unidades = Number(lote.unidades_producidas) || 1;
              const unidadLabel = esAcorde
                ? unidades === 1
                  ? 'lote'
                  : 'lotes'
                : unidades === 1
                  ? 'frasco'
                  : 'frascos';

              const iconoFechaClase = esDescartado
                ? 'text-pa-danger-text/80'
                : estaListo || esEmbotellado
                  ? 'text-pa-success-text'
                  : 'text-pa-gold';

              return (
                <Link
                  key={lote.id}
                  href={`/lotes/${lote.id}`}
                  className={`pa-card group flex items-center justify-between gap-4 p-5 transition hover:shadow-lg ${
                    esDescartado
                      ? 'border-pa-danger-stroke/40 opacity-90 hover:border-pa-danger-stroke'
                      : estaListo || esEmbotellado
                        ? 'hover:border-pa-success-stroke/80'
                        : 'hover:border-pa-gold-muted'
                  }`}
                >
                  {/* Zona Izquierda */}
                  <div className="flex min-w-0 flex-1 flex-col justify-between">
                    {/* Fila de badges superior */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="inline-flex items-center rounded-full border border-pa-border bg-pa-surface-2 px-2.5 py-0.5 text-[11px] font-semibold tracking-wide text-pa-text">
                        {lote.codigo_lote} · {etiquetaConc}
                      </span>

                      {familiaNombre && (
                        <span className="inline-flex items-center rounded-full border border-pa-gold-muted/40 bg-pa-gold-container/70 px-2.5 py-0.5 text-[11px] font-medium text-pa-gold-light">
                          {familiaNombre}
                        </span>
                      )}

                      {esDescartado ? (
                        <span className="inline-flex items-center rounded-full border border-pa-danger-stroke/70 bg-pa-danger-bg px-2.5 py-0.5 text-[11px] font-bold text-pa-danger-text">
                          Descartado
                        </span>
                      ) : esEmbotellado ? (
                        <span className="inline-flex items-center rounded-full border border-pa-success-stroke/60 bg-pa-success-bg px-2.5 py-0.5 text-[11px] font-bold text-pa-success-text">
                          Embotellado
                        </span>
                      ) : estaListo ? (
                        <span className="inline-flex items-center rounded-full border border-pa-success-stroke/60 bg-pa-success-bg px-2.5 py-0.5 text-[11px] font-bold text-pa-success-text">
                          Listo
                        </span>
                      ) : null}
                    </div>

                    {/* Título principal */}
                    <h2 className="mt-2.5 truncate font-serif text-xl font-semibold text-pa-text transition group-hover:text-pa-gold-light">
                      {capitalizarNombre(
                        lote.formula?.nombre ??
                          formulaCompleta?.nombre ??
                          `Fórmula #${lote.id_formula}`
                      )}
                    </h2>

                    {/* Fechas */}
                    <div className="mt-2.5 space-y-1 text-xs text-pa-text-2">
                      <p className="flex items-center gap-1.5">
                        <Calendar className={`h-3.5 w-3.5 shrink-0 ${iconoFechaClase}`} />
                        <span>
                          Comienzo:{' '}
                          <strong className="font-medium text-pa-text">
                            {formatearFechaDesdeIso(lote.fecha_elaboracion)}
                          </strong>
                        </span>
                      </p>
                      <p className="flex items-center gap-1.5">
                        <CalendarCheck className={`h-3.5 w-3.5 shrink-0 ${iconoFechaClase}`} />
                        <span>
                          Fin est.:{' '}
                          <strong className="font-medium text-pa-text">
                            {formatearFechaDesdeIso(lote.fecha_elaboracion, diasTotales)}
                          </strong>
                        </span>
                      </p>
                      {esDescartado && lote.motivo_descarte?.trim() && (
                        <p className="truncate pt-0.5 text-[11px] text-pa-danger-text">
                          Motivo: {lote.motivo_descarte.trim()}
                        </p>
                      )}
                    </div>

                    {/* Pie: volumen/unidades + tags */}
                    <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-pa-border/60 pt-2.5 text-xs">
                      <span className="font-medium text-pa-text-2 tabular-nums">
                        <strong className="text-pa-text">
                          {formatearVolumen(lote.volumen_total_ml)} {esAcorde ? 'g' : 'ml'}
                        </strong>{' '}
                        · {unidades} {unidadLabel}
                      </span>

                      {tagsMostrar.length > 0 && (
                        <div className="flex items-center gap-1 overflow-hidden">
                          {tagsMostrar.map((tag) => (
                            <span
                              key={tag}
                              className="shrink-0 rounded-full border border-pa-border bg-pa-surface-2 px-2 py-0.5 text-[10px] font-medium text-pa-gold-light"
                            >
                              #{tag}
                            </span>
                          ))}
                          {tagsRestantes > 0 && (
                            <span className="shrink-0 rounded-full border border-pa-border bg-pa-surface-2 px-1.5 py-0.5 text-[10px] font-semibold text-pa-text-2">
                              +{tagsRestantes}
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Zona Derecha: Probeta animada */}
                  <div className="flex shrink-0 items-center border-l border-pa-border/50 pl-4">
                    <ProbetaMaceracion porcentaje={porcentaje} estado={lote.estado} />
                  </div>
                </Link>
              );
            }
          )}
        </div>
      )}
    </div>
  );
}
