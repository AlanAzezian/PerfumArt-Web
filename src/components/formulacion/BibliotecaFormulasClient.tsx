'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  Calculator,
  Check,
  Compass,
  Copy,
  FlaskConical,
  MoreVertical,
  Pencil,
  Plus,
  Search,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import type { FormulaCompleta, MateriaPrima, TipoFormulacion } from '@/types/database';
import {
  capitalizarNombre,
  obtenerCategoriaConcentracion,
} from '@/types/database';
import {
  coincideFormulaConBusqueda,
  normalizarTag,
  normalizarTextoBusqueda,
} from '@/lib/search-helpers';
import {
  duplicarFormulaComoVersion,
  eliminarFormula,
} from '@/app/(app)/formulacion/actions';
import { usePerfumArtData } from '@/components/providers/PerfumArtDataProvider';

type FiltroTipo = 'TODOS' | TipoFormulacion;

const FILTROS_TIPO: { id: FiltroTipo; label: string }[] = [
  { id: 'TODOS', label: 'Todos' },
  { id: 'PERFUME', label: 'Perfumes' },
  { id: 'ACORDE', label: 'Acordes' },
];

export function BibliotecaFormulasClient() {
  const router = useRouter();
  const {
    formulas,
    materiasPrimas,
    familiasOlfativas,
    lotes,
    refreshData,
  } = usePerfumArtData();

  const [busqueda, setBusqueda] = useState('');
  const [filtroTipo, setFiltroTipo] = useState<FiltroTipo>('TODOS');
  const [filtroFamiliaId, setFiltroFamiliaId] = useState<string>('TODAS');
  const [tagFiltro, setTagFiltro] = useState<string | null>(null);
  const [filtrosAbiertos, setFiltrosAbiertos] = useState(false);

  // Menú contextual por tarjeta y modal de eliminación
  const [menuAbiertoId, setMenuAbiertoId] = useState<number | null>(null);
  const menuContenedorRef = useRef<HTMLDivElement | null>(null);
  const [formulaAEliminar, setFormulaAEliminar] = useState<FormulaCompleta | null>(null);
  const [eliminando, setEliminando] = useState(false);
  const [errorEliminar, setErrorEliminar] = useState<string | null>(null);
  const [idDuplicando, setIdDuplicando] = useState<number | null>(null);
  const [toast, setToast] = useState<{ tipo: 'ok' | 'error'; texto: string } | null>(null);

  const mostrarToast = (tipo: 'ok' | 'error', texto: string) => {
    setToast({ tipo, texto });
    window.setTimeout(() => {
      setToast((prev) => (prev?.texto === texto ? null : prev));
    }, 3500);
  };

  // Cerrar menú flotante al hacer clic fuera
  useEffect(() => {
    if (menuAbiertoId === null) return;
    const onMouseDown = (e: MouseEvent) => {
      if (
        menuContenedorRef.current &&
        !menuContenedorRef.current.contains(e.target as Node)
      ) {
        setMenuAbiertoId(null);
      }
    };
    document.addEventListener('mousedown', onMouseDown);
    return () => document.removeEventListener('mousedown', onMouseDown);
  }, [menuAbiertoId]);

  // Cerrar menú flotante o modal de eliminación con Escape
  useEffect(() => {
    if (menuAbiertoId === null && !formulaAEliminar) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (menuAbiertoId !== null) setMenuAbiertoId(null);
        if (formulaAEliminar && !eliminando) {
          setFormulaAEliminar(null);
          setErrorEliminar(null);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [menuAbiertoId, formulaAEliminar, eliminando]);

  const mapaMP = useMemo(() => {
    const map = new Map<number, MateriaPrima>();
    for (const mp of materiasPrimas) map.set(mp.id, mp);
    return map;
  }, [materiasPrimas]);

  const mapaFamilias = useMemo(() => {
    const map = new Map<number, string>();
    for (const fam of familiasOlfativas) map.set(fam.id, fam.nombre);
    return map;
  }, [familiasOlfativas]);

  // Cantidad de lotes elaborados por fórmula (en memoria)
  const lotesPorFormula = useMemo(() => {
    const map = new Map<number, number>();
    for (const l of lotes) {
      map.set(l.id_formula, (map.get(l.id_formula) ?? 0) + 1);
    }
    return map;
  }, [lotes]);

  // Resumen inline de cabecera
  const metricas = useMemo(() => {
    let perfumes = 0;
    let acordes = 0;
    for (const f of formulas) {
      if (f.tipo === 'ACORDE') acordes += 1;
      else perfumes += 1;
    }
    return { total: formulas.length, perfumes, acordes };
  }, [formulas]);

  // Palabras clave del usuario presentes en sus fórmulas
  const tagsDisponibles = useMemo(() => {
    const mapa = new Map<string, { label: string; count: number }>();
    for (const f of formulas) {
      for (const raw of f.tags ?? []) {
        const limpio = normalizarTag(raw);
        if (!limpio) continue;
        const key = normalizarTextoBusqueda(limpio);
        const prev = mapa.get(key);
        if (prev) prev.count += 1;
        else mapa.set(key, { label: limpio, count: 1 });
      }
    }
    return Array.from(mapa.values())
      .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, 'es'))
      .slice(0, 14)
      .map((item) => item.label);
  }, [formulas]);

  const formulasFiltradas = useMemo(() => {
    const famIdNum = filtroFamiliaId !== 'TODAS' ? Number(filtroFamiliaId) : null;
    const tagNorm = tagFiltro ? normalizarTextoBusqueda(tagFiltro) : null;

    return formulas.filter((f) => {
      if (filtroTipo !== 'TODOS' && f.tipo !== filtroTipo) return false;
      if (famIdNum !== null && f.id_familia !== famIdNum) return false;

      if (tagNorm) {
        const tieneTag = (f.tags ?? []).some(
          (t) => normalizarTextoBusqueda(t) === tagNorm
        );
        if (!tieneTag) return false;
      }

      return coincideFormulaConBusqueda(
        busqueda,
        f,
        mapaMP,
        mapaFamilias.get(f.id_familia)
      );
    });
  }, [formulas, busqueda, filtroTipo, filtroFamiliaId, tagFiltro, mapaMP, mapaFamilias]);

  const filtrosPanelActivos =
    (filtroTipo !== 'TODOS' ? 1 : 0) +
    (filtroFamiliaId !== 'TODAS' ? 1 : 0) +
    (tagFiltro !== null ? 1 : 0);

  const hayFiltrosActivos =
    busqueda.trim().length > 0 || filtrosPanelActivos > 0;

  const limpiarFiltros = () => {
    setBusqueda('');
    setFiltroTipo('TODOS');
    setFiltroFamiliaId('TODAS');
    setTagFiltro(null);
  };

  const handleDuplicar = async (formula: FormulaCompleta) => {
    if (idDuplicando !== null) return;
    setMenuAbiertoId(null);
    setIdDuplicando(formula.id);
    const res = await duplicarFormulaComoVersion(formula.id);
    if (!res.ok || !res.id) {
      setIdDuplicando(null);
      mostrarToast('error', res.error ?? 'No se pudo duplicar la fórmula.');
      return;
    }
    await refreshData();
    router.push(`/formulacion/${res.id}/editar`);
  };

  const handleConfirmarEliminar = async () => {
    if (!formulaAEliminar) return;
    setErrorEliminar(null);
    setEliminando(true);
    const res = await eliminarFormula(formulaAEliminar.id);
    setEliminando(false);

    if (!res.ok) {
      setErrorEliminar(res.error ?? 'No se pudo eliminar la fórmula.');
      return;
    }

    const nombreEliminado = formulaAEliminar.nombre;
    setFormulaAEliminar(null);
    mostrarToast('ok', `✓ "${capitalizarNombre(nombreEliminado)}" eliminada de tu biblioteca`);
    void refreshData();
  };

  return (
    <div className="space-y-4">
      {/* Toast flotante */}
      {toast && (
        <div
          role="status"
          className={`fixed right-4 top-16 z-50 max-w-sm rounded-2xl border px-4 py-3 text-xs font-semibold shadow-xl md:top-6 ${
            toast.tipo === 'ok'
              ? 'border-pa-success-stroke bg-pa-success-bg text-pa-success-text'
              : 'border-pa-danger-stroke bg-pa-danger-bg text-pa-danger-text'
          }`}
        >
          {toast.texto}
        </div>
      )}

      {/* 1. Cabecera minimalista */}
      <header className="space-y-1">
        <p className="pa-overline">ATELIER DE CREACIÓN · BIBLIOTECA</p>
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <h1 className="font-serif text-3xl font-bold tracking-tight text-pa-text sm:text-4xl">
            Fórmulas
          </h1>
          <p className="text-xs font-medium text-pa-text-2 tabular-nums">
            <span className="font-semibold text-[#E5C158]">{metricas.perfumes}</span>{' '}
            {metricas.perfumes === 1 ? 'Perfume' : 'Perfumes'}
            <span className="mx-1.5 text-pa-hint">·</span>
            <span className="font-semibold text-[#C4B5FD]">{metricas.acordes}</span>{' '}
            {metricas.acordes === 1 ? 'Acorde' : 'Acordes'}
          </p>
        </div>
      </header>

      {/* 2. Barra de herramientas principal unificada */}
      <div className="space-y-2.5">
        <div className="flex flex-col gap-2.5 md:flex-row md:items-center">
          {/* Izquierda: buscador pill + botón de filtros integrado */}
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-pa-gold-muted" />
            <input
              type="search"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              placeholder="Buscar por nombre, nota, ingrediente o tag..."
              className="pa-input w-full rounded-full py-2.5 pl-11 pr-20 text-sm"
              aria-label="Buscar fórmulas y acordes"
            />
            <div className="absolute right-2 top-1/2 flex -translate-y-1/2 items-center gap-1">
              {busqueda && (
                <button
                  type="button"
                  onClick={() => setBusqueda('')}
                  className="flex h-7 w-7 items-center justify-center rounded-full text-pa-text-2 transition hover:bg-pa-surface hover:text-pa-text"
                  aria-label="Limpiar búsqueda"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setFiltrosAbiertos((prev) => !prev)}
                aria-expanded={filtrosAbiertos}
                aria-controls="panel-filtros-biblioteca"
                title="Mostrar u ocultar filtros"
                aria-label="Mostrar u ocultar filtros"
                className={`relative flex h-8 w-8 items-center justify-center rounded-full border transition ${
                  filtrosAbiertos || filtrosPanelActivos > 0
                    ? 'border-[#D4AF37]/70 bg-[#D4AF37]/15 text-[#E5C158]'
                    : 'border-transparent text-pa-text-2 hover:border-[#362850] hover:bg-[#1E162D] hover:text-pa-text'
                }`}
              >
                <SlidersHorizontal className="h-4 w-4" />
                {filtrosPanelActivos > 0 && (
                  <span
                    className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full border border-[#120C1C] bg-[#D4AF37]"
                    aria-hidden="true"
                  />
                )}
              </button>
            </div>
          </div>

          {/* Derecha: accesos directos a + Perfume y + Acorde */}
          <div className="flex shrink-0 items-center gap-2">
            <Link
              href="/formulacion/nueva?tipo=PERFUME"
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full bg-[#D4AF37] px-4 py-2.5 text-xs font-semibold text-[#120C1C] shadow-sm transition hover:brightness-110 active:scale-[0.99] md:flex-initial"
            >
              <Plus className="h-3.5 w-3.5 stroke-[2.5]" />
              Perfume
            </Link>
            <Link
              href="/formulacion/nueva?tipo=ACORDE"
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full border border-[#362850] bg-[#1E162D] px-4 py-2.5 text-xs font-semibold text-pa-text transition hover:border-[#D4AF37]/60 hover:text-[#E5C158] md:flex-initial"
            >
              <Plus className="h-3.5 w-3.5 text-[#D4AF37]" />
              Acorde
            </Link>
          </div>
        </div>

        {/* Panel desplegable de filtros (cerrado por defecto) */}
        {filtrosAbiertos && (
          <div
            id="panel-filtros-biblioteca"
            className="space-y-3 rounded-2xl border border-[#362850] bg-[#1E162D] p-3.5 shadow-lg"
          >
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              {/* Chips de tipo */}
              <div className="flex flex-wrap items-center gap-1.5">
                {FILTROS_TIPO.map((f) => {
                  const activo = filtroTipo === f.id;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setFiltroTipo(f.id)}
                      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition ${
                        activo
                          ? 'border-[#D4AF37]/70 bg-[#D4AF37]/15 text-[#E5C158]'
                          : 'border-[#362850] bg-[#161024] text-pa-text-2 hover:border-[#4B396E] hover:text-pa-text'
                      }`}
                    >
                      {activo && <Check className="h-3 w-3 text-[#D4AF37]" />}
                      {f.label}
                    </button>
                  );
                })}
              </div>

              {/* Selector de Familia Olfativa + Limpiar filtros */}
              <div className="flex flex-wrap items-center gap-2">
                <label
                  htmlFor="filtro-familia-biblioteca"
                  className="shrink-0 text-[10px] font-bold uppercase tracking-wider text-pa-hint"
                >
                  Familia
                </label>
                <select
                  id="filtro-familia-biblioteca"
                  value={filtroFamiliaId}
                  onChange={(e) => setFiltroFamiliaId(e.target.value)}
                  className="pa-input rounded-lg px-2.5 py-1.5 text-xs font-semibold"
                >
                  <option value="TODAS">Todas las familias</option>
                  {familiasOlfativas.map((fam) => (
                    <option key={fam.id} value={fam.id}>
                      {fam.nombre}
                    </option>
                  ))}
                </select>

                {hayFiltrosActivos && (
                  <button
                    type="button"
                    onClick={limpiarFiltros}
                    className="inline-flex items-center gap-1 rounded-full border border-[#362850] bg-[#161024] px-3 py-1.5 text-[11px] font-semibold text-pa-text-2 transition hover:border-[#D4AF37]/60 hover:text-[#E5C158]"
                  >
                    <X className="h-3 w-3" />
                    Limpiar filtros
                  </button>
                )}
              </div>
            </div>

            {/* Chips rápidos de palabras clave (tags) */}
            {tagsDisponibles.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 border-t border-[#362850]/70 pt-2.5">
                <span className="mr-1 text-[10px] font-bold uppercase tracking-wider text-pa-hint">
                  Tags:
                </span>
                {tagsDisponibles.map((tag) => {
                  const activo =
                    tagFiltro !== null &&
                    normalizarTextoBusqueda(tagFiltro) === normalizarTextoBusqueda(tag);
                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => setTagFiltro(activo ? null : tag)}
                      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition ${
                        activo
                          ? 'border-[#D4AF37]/70 bg-[#D4AF37]/15 text-[#E5C158]'
                          : 'border-[#362850] bg-[#161024] text-[#C4B8D9] hover:border-[#D4AF37]/50 hover:text-[#E5C158]'
                      }`}
                    >
                      #{tag}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* 3. Grilla de Tarjetas Compactas o Estado vacío */}
      {formulasFiltradas.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-[#362850] bg-[#1E162D] px-6 py-12 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-[#D4AF37]/30 bg-[#D4AF37]/10 text-[#D4AF37]">
            <FlaskConical className="h-6 w-6" />
          </div>
          <h2 className="mt-3.5 font-serif text-xl font-bold text-pa-text">
            {formulas.length === 0
              ? 'Tu biblioteca aún está vacía'
              : 'No se encontraron fórmulas con esos filtros'}
          </h2>
          <p className="mt-1 max-w-md text-xs leading-relaxed text-pa-text-2 sm:text-sm">
            {formulas.length === 0
              ? 'Diseñá tu primer Perfume o Acorde Aromático para simular su pirámide olfativa y calcular lotes de producción.'
              : 'Probá limpiar los filtros o buscar por el nombre, notas, tags o ingredientes de otra creación.'}
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
            {hayFiltrosActivos && formulas.length > 0 && (
              <button
                type="button"
                onClick={limpiarFiltros}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#362850] bg-[#161024] px-4 py-2 text-xs font-semibold text-pa-text-2 transition hover:border-[#D4AF37]/60 hover:text-[#E5C158]"
              >
                <X className="h-3.5 w-3.5" />
                Limpiar filtros
              </button>
            )}
            <Link
              href="/formulacion/nueva?tipo=PERFUME"
              className="inline-flex items-center gap-1.5 rounded-full bg-[#D4AF37] px-4 py-2 text-xs font-semibold text-[#120C1C] transition hover:brightness-110"
            >
              <Plus className="h-3.5 w-3.5 stroke-[2.5]" />
              Perfume
            </Link>
            <Link
              href="/formulacion/nueva?tipo=ACORDE"
              className="inline-flex items-center gap-1.5 rounded-full border border-[#362850] bg-[#1E162D] px-4 py-2 text-xs font-semibold text-pa-text transition hover:border-[#D4AF37]/60 hover:text-[#E5C158]"
            >
              <Plus className="h-3.5 w-3.5 text-[#D4AF37]" />
              Acorde
            </Link>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
          {formulasFiltradas.map((f) => {
            const esAcorde = f.tipo === 'ACORDE';
            const familiaNombre = mapaFamilias.get(f.id_familia) ?? 'Sin familia';
            const pctS = Number(f.pct_notas_salida) || 0;
            const pctC = Number(f.pct_notas_corazon) || 0;
            const pctF = Number(f.pct_notas_fondo) || 0;
            const conc = Number(f.concentracion_final) || 20;
            const catConc = obtenerCategoriaConcentracion(conc);
            const cantLotes = lotesPorFormula.get(f.id) ?? 0;
            const notasLimpias = (f.notas ?? '').trim();
            const tagsList = Array.isArray(f.tags) ? f.tags : [];
            const duplicandoEsta = idDuplicando === f.id;
            const menuAbierto = menuAbiertoId === f.id;
            const nombreFormateado = capitalizarNombre(f.nombre);

            return (
              <article
                key={f.id}
                role="button"
                tabIndex={0}
                onClick={() => router.push(`/simulador?formula=${f.id}`)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    router.push(`/simulador?formula=${f.id}`);
                  }
                }}
                aria-label={`Abrir ${nombreFormateado} en el Simulador`}
                className={`group relative flex cursor-pointer items-center justify-between gap-3.5 rounded-2xl border border-[#362850] bg-[#1E162D] p-4 transition hover:border-[#4B396E] focus:outline-none focus-visible:border-[#D4AF37] ${
                  menuAbierto ? 'z-20 border-[#4B396E]' : 'z-0'
                }`}
              >
                {/* Zona Izquierda: identidad, balance piramidal y detalle discreto */}
                <div className="min-w-0 flex-1 space-y-2">
                  <h2 className="truncate font-serif text-lg font-semibold leading-snug text-pa-text transition group-hover:text-[#F5E6B8]">
                    {nombreFormateado}
                  </h2>

                  {/* Subtítulo compacto en una sola línea */}
                  <div className="flex items-center gap-1.5 overflow-hidden text-xs text-pa-text-2">
                    <span
                      className={`shrink-0 rounded-md border px-1.5 py-0.5 text-[10px] font-bold tracking-wide ${
                        esAcorde
                          ? 'border-[#5E498C] bg-[#2D2246] text-[#C4B5FD]'
                          : 'border-[#D4AF37]/40 bg-[#D4AF37]/12 text-[#E5C158]'
                      }`}
                    >
                      {esAcorde ? 'Acorde 100%' : `${catConc.codigo} ${conc.toFixed(0)}%`}
                    </span>
                    <span className="truncate font-medium text-pa-text-2">
                      {familiaNombre}
                    </span>
                    <span className="shrink-0 text-pa-hint">·</span>
                    <span className="shrink-0 text-[11px] text-pa-hint tabular-nums">
                      {f.detalles.length} ins.
                      {cantLotes > 0
                        ? ` · ${cantLotes} ${cantLotes === 1 ? 'lote' : 'lotes'}`
                        : ''}
                    </span>
                  </div>

                  {/* Micro-barra proporcional de pirámide + porcentajes compactos */}
                  <div className="flex items-center gap-2.5">
                    <div
                      className="flex h-1.5 flex-1 overflow-hidden rounded-full bg-[#161024]"
                      aria-label={`Pirámide: Salida ${pctS.toFixed(0)}%, Corazón ${pctC.toFixed(0)}%, Fondo ${pctF.toFixed(0)}%`}
                    >
                      {pctS > 0 && (
                        <div
                          className="h-full bg-[#EAB308]"
                          style={{ width: `${pctS}%` }}
                          title={`Salida ${pctS.toFixed(0)}%`}
                        />
                      )}
                      {pctC > 0 && (
                        <div
                          className="h-full bg-[#F59E0B]"
                          style={{ width: `${pctC}%` }}
                          title={`Corazón ${pctC.toFixed(0)}%`}
                        />
                      )}
                      {pctF > 0 && (
                        <div
                          className="h-full bg-[#D4AF37]"
                          style={{ width: `${pctF}%` }}
                          title={`Fondo ${pctF.toFixed(0)}%`}
                        />
                      )}
                    </div>
                    <span className="shrink-0 text-[11px] font-medium text-pa-text-2 tabular-nums">
                      {pctS.toFixed(0)} / {pctC.toFixed(0)} / {pctF.toFixed(0)}%
                    </span>
                  </div>

                  {/* Opcional discreto: máx. 1 renglón (hasta 2 tags o 1 línea de notas) */}
                  {(tagsList.length > 0 || notasLimpias) && (
                    <div className="flex items-center gap-1.5 overflow-hidden pt-0.5">
                      {tagsList.length > 0 ? (
                        <>
                          {tagsList.slice(0, 2).map((tag) => (
                            <span
                              key={tag}
                              className="shrink-0 rounded-full border border-[#362850] bg-[#161024] px-2 py-0.5 text-[10px] font-medium text-[#E5C378]"
                            >
                              #{tag}
                            </span>
                          ))}
                          {tagsList.length > 2 && (
                            <span className="shrink-0 text-[10px] font-semibold text-pa-hint">
                              +{tagsList.length - 2}
                            </span>
                          )}
                        </>
                      ) : (
                        <p className="truncate text-[11px] text-pa-hint">
                          {notasLimpias}
                        </p>
                      )}
                    </div>
                  )}
                </div>

                {/* Zona Derecha: grilla compacta 2×2 de acciones rápidas por ícono */}
                <div
                  className="grid shrink-0 grid-cols-2 gap-1.5"
                  onClick={(e) => e.stopPropagation()}
                  onKeyDown={(e) => e.stopPropagation()}
                >
                  <Link
                    href={`/formulacion/${f.id}/editar`}
                    title="Editar fórmula"
                    aria-label={`Editar ${nombreFormateado}`}
                    className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#362850] bg-[#161024] text-pa-text-2 transition hover:border-[#D4AF37]/60 hover:text-[#E5C158]"
                  >
                    <Pencil className="h-4 w-4" />
                  </Link>

                  <Link
                    href={`/simulador?formula=${f.id}`}
                    title="Abrir en Simulador"
                    aria-label={`Simular ${nombreFormateado}`}
                    className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#362850] bg-[#161024] text-pa-text-2 transition hover:border-[#D4AF37]/60 hover:text-[#E5C158]"
                  >
                    <Compass className="h-4 w-4" />
                  </Link>

                  <Link
                    href={`/calculadora?formula=${f.id}`}
                    title="Calcular lote"
                    aria-label={`Calcular lote de ${nombreFormateado}`}
                    className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#362850] bg-[#161024] text-pa-text-2 transition hover:border-[#D4AF37]/60 hover:text-[#E5C158]"
                  >
                    <Calculator className="h-4 w-4" />
                  </Link>

                  <div
                    className="relative"
                    ref={menuAbierto ? menuContenedorRef : undefined}
                  >
                    <button
                      type="button"
                      onClick={() =>
                        setMenuAbiertoId((prev) => (prev === f.id ? null : f.id))
                      }
                      aria-haspopup="menu"
                      aria-expanded={menuAbierto}
                      title="Más acciones"
                      aria-label={`Más acciones para ${nombreFormateado}`}
                      className={`flex h-9 w-9 items-center justify-center rounded-lg border transition ${
                        menuAbierto
                          ? 'border-[#D4AF37]/70 bg-[#D4AF37]/15 text-[#E5C158]'
                          : 'border-[#362850] bg-[#161024] text-pa-text-2 hover:border-[#D4AF37]/60 hover:text-[#E5C158]'
                      }`}
                    >
                      <MoreVertical className="h-4 w-4" />
                    </button>

                    {menuAbierto && (
                      <div
                        role="menu"
                        className="absolute right-0 top-10 z-30 w-44 rounded-xl border border-[#362850] bg-[#161024] p-1 shadow-2xl"
                      >
                        <button
                          type="button"
                          role="menuitem"
                          disabled={idDuplicando !== null}
                          onClick={() => handleDuplicar(f)}
                          className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-pa-text transition hover:bg-[#1E162D] hover:text-[#E5C158] disabled:opacity-40"
                        >
                          <Copy
                            className={`h-3.5 w-3.5 shrink-0 ${
                              duplicandoEsta ? 'animate-pulse text-[#D4AF37]' : 'text-pa-text-2'
                            }`}
                          />
                          {duplicandoEsta ? 'Duplicando...' : 'Duplicar como v2'}
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setMenuAbiertoId(null);
                            setErrorEliminar(null);
                            setFormulaAEliminar(f);
                          }}
                          className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-pa-danger-text transition hover:bg-pa-danger-bg"
                        >
                          <Trash2 className="h-3.5 w-3.5 shrink-0" />
                          Eliminar
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Modal Eliminar Fórmula (Dark Luxury, sin window.confirm) */}
      {formulaAEliminar && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="titulo-modal-eliminar-formula"
          onClick={() => {
            if (!eliminando) {
              setFormulaAEliminar(null);
              setErrorEliminar(null);
            }
          }}
        >
          <div
            className="w-full max-w-md rounded-3xl border border-pa-danger-stroke/80 bg-pa-dialog p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-pa-danger-stroke/60 bg-pa-danger-bg text-pa-danger-text">
                  <AlertTriangle className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-pa-danger-text">
                    ELIMINAR CREACIÓN
                  </p>
                  <h2
                    id="titulo-modal-eliminar-formula"
                    className="mt-0.5 font-serif text-2xl font-bold text-pa-text"
                  >
                    ¿Eliminar fórmula?
                  </h2>
                </div>
              </div>
              <button
                type="button"
                disabled={eliminando}
                onClick={() => {
                  setFormulaAEliminar(null);
                  setErrorEliminar(null);
                }}
                className="rounded-xl p-2 text-pa-text-2 hover:bg-pa-surface-2 hover:text-pa-text disabled:opacity-40"
                aria-label="Cerrar"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <p className="mt-4 text-sm leading-relaxed text-pa-text-2">
              Vas a eliminar{' '}
              <strong className="text-pa-text">
                «{capitalizarNombre(formulaAEliminar.nombre)}»
              </strong>{' '}
              y su desglose de ingredientes. Esta acción no se puede deshacer.
            </p>

            {errorEliminar && (
              <div className="mt-4 rounded-xl border border-pa-danger-stroke bg-pa-danger-bg px-3.5 py-2.5 text-xs font-medium text-pa-danger-text">
                {errorEliminar}
              </div>
            )}

            <div className="mt-6 flex items-center justify-end gap-3">
              <button
                type="button"
                disabled={eliminando}
                onClick={() => {
                  setFormulaAEliminar(null);
                  setErrorEliminar(null);
                }}
                className="pa-btn-outline px-4 py-2.5 text-xs font-bold"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={eliminando}
                onClick={handleConfirmarEliminar}
                className="rounded-xl border border-pa-danger-stroke bg-pa-danger-bg px-5 py-2.5 text-xs font-bold text-pa-danger-text transition hover:brightness-110 disabled:opacity-50"
              >
                {eliminando ? 'Eliminando...' : 'Eliminar Fórmula'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
