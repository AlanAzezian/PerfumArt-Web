'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  Calculator,
  Check,
  CopyPlus,
  FlaskConical,
  Layers,
  Pencil,
  Plus,
  Radar,
  Search,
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

  // Modales y acciones
  const [modalNuevaAbierto, setModalNuevaAbierto] = useState(false);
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

  // Cerrar modales con Escape
  useEffect(() => {
    if (!modalNuevaAbierto && !formulaAEliminar) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (modalNuevaAbierto) setModalNuevaAbierto(false);
        if (formulaAEliminar && !eliminando) {
          setFormulaAEliminar(null);
          setErrorEliminar(null);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [modalNuevaAbierto, formulaAEliminar, eliminando]);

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

  // Métricas de cabecera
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

  const hayFiltrosActivos =
    busqueda.trim().length > 0 ||
    filtroTipo !== 'TODOS' ||
    filtroFamiliaId !== 'TODAS' ||
    tagFiltro !== null;

  const limpiarFiltros = () => {
    setBusqueda('');
    setFiltroTipo('TODOS');
    setFiltroFamiliaId('TODAS');
    setTagFiltro(null);
  };

  const handleDuplicar = async (formula: FormulaCompleta) => {
    if (idDuplicando !== null) return;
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
    <div className="space-y-5">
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

      {/* Cabecera */}
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="pa-overline">ATELIER DE CREACIÓN · BIBLIOTECA</p>
          <h1 className="mt-1 font-serif text-3xl font-bold text-pa-text">
            Fórmulas y Acordes
          </h1>
          <p className="mt-1.5 text-sm text-pa-text-2">
            <strong className="text-pa-text">{metricas.total}</strong>{' '}
            {metricas.total === 1 ? 'creación' : 'creaciones'} ·{' '}
            <strong className="text-pa-gold-light">{metricas.perfumes}</strong>{' '}
            {metricas.perfumes === 1 ? 'Perfume' : 'Perfumes'} ·{' '}
            <strong className="text-[#C4B5FD]">{metricas.acordes}</strong>{' '}
            {metricas.acordes === 1 ? 'Acorde' : 'Acordes'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setModalNuevaAbierto(true)}
          className="pa-btn-primary inline-flex items-center justify-center gap-2 px-5 py-3 text-sm"
        >
          <Plus className="h-4 w-4" />
          Nueva Fórmula
        </button>
      </header>

      {/* Buscador inteligente (0 ms en memoria) */}
      <div className="relative">
        <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-pa-gold-muted" />
        <input
          type="search"
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
          placeholder="Buscar por nombre, notas, #palabras clave o ingredientes (ej: mar, bergamota)..."
          className="pa-input w-full py-3 pl-11 pr-10 text-sm"
          aria-label="Buscar fórmulas y acordes"
        />
        {busqueda && (
          <button
            type="button"
            onClick={() => setBusqueda('')}
            className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1 text-pa-text-2 hover:bg-pa-surface hover:text-pa-text"
            aria-label="Limpiar búsqueda"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Filtros de tipo + selector de familia olfativa */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          {FILTROS_TIPO.map((f) => {
            const activo = filtroTipo === f.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => setFiltroTipo(f.id)}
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

        <div className="flex items-center gap-2">
          <label
            htmlFor="filtro-familia-biblioteca"
            className="shrink-0 text-[11px] font-semibold uppercase tracking-wider text-pa-hint"
          >
            Familia:
          </label>
          <select
            id="filtro-familia-biblioteca"
            value={filtroFamiliaId}
            onChange={(e) => setFiltroFamiliaId(e.target.value)}
            className="pa-input px-3 py-1.5 text-xs font-semibold"
          >
            <option value="TODAS">Todas las familias</option>
            {familiasOlfativas.map((fam) => (
              <option key={fam.id} value={fam.id}>
                {fam.nombre}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Fila compacta opcional de palabras clave del usuario */}
      {tagsDisponibles.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-[10px] font-bold uppercase tracking-wider text-pa-hint">
            Tus tags:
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
                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium transition ${
                  activo
                    ? 'border-pa-gold bg-pa-gold-container text-pa-gold-light'
                    : 'border-[#453663] bg-[#2A213D]/80 text-[#C4B8D9] hover:border-pa-gold-muted hover:text-[#E5C378]'
                }`}
              >
                #{tag}
              </button>
            );
          })}
        </div>
      )}

      {/* Listado o Estado vacío */}
      {formulasFiltradas.length === 0 ? (
        <div className="pa-card flex flex-col items-center justify-center px-6 py-14 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-pa-gold-container text-pa-gold">
            <FlaskConical className="h-7 w-7" />
          </div>
          <h2 className="mt-4 font-serif text-2xl font-bold text-pa-text">
            {formulas.length === 0
              ? 'Tu biblioteca aún está vacía'
              : 'No se encontraron fórmulas con esos filtros'}
          </h2>
          <p className="mt-1.5 max-w-md text-sm text-pa-text-2">
            {formulas.length === 0
              ? 'Diseñá tu primer Perfume o Acorde Aromático para simular su pirámide olfativa y calcular lotes de producción.'
              : 'Probá limpiar los filtros o buscar por el nombre, notas o ingredientes de otra creación.'}
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
            {hayFiltrosActivos && formulas.length > 0 && (
              <button
                type="button"
                onClick={limpiarFiltros}
                className="pa-btn-outline px-4 py-2.5 text-xs font-bold"
              >
                Limpiar filtros
              </button>
            )}
            <button
              type="button"
              onClick={() => setModalNuevaAbierto(true)}
              className="pa-btn-primary inline-flex items-center gap-2 px-5 py-2.5 text-sm"
            >
              <Plus className="h-4 w-4" />
              {formulas.length === 0 ? 'Crear mi primera fórmula' : 'Nueva Fórmula'}
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {formulasFiltradas.map((f) => {
            const esAcorde = f.tipo === 'ACORDE';
            const familiaNombre = mapaFamilias.get(f.id_familia) ?? 'Sin familia';
            const pctS = Number(f.pct_notas_salida) || 0;
            const pctC = Number(f.pct_notas_corazon) || 0;
            const pctF = Number(f.pct_notas_fondo) || 0;
            const conc = Number(f.concentracion_final) || 20;
            const catConc = obtenerCategoriaConcentracion(conc);
            const totalGramos = f.detalles.reduce((sum, d) => sum + Number(d.gramos), 0);
            const cantLotes = lotesPorFormula.get(f.id) ?? 0;
            const notasLimpias = (f.notas ?? '').trim();
            const tagsList = Array.isArray(f.tags) ? f.tags : [];
            const duplicandoEsta = idDuplicando === f.id;

            return (
              <article
                key={f.id}
                className="pa-card flex flex-col justify-between p-5 transition hover:border-pa-gold-muted hover:shadow-lg"
              >
                <div className="space-y-3.5">
                  {/* Cabecera de tarjeta */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                            esAcorde
                              ? 'border-[#5E498C] bg-[#2D2246] text-[#C4B5FD]'
                              : 'border-pa-gold-muted bg-pa-gold-container text-pa-gold-light'
                          }`}
                        >
                          {esAcorde ? (
                            <Layers className="h-3 w-3" />
                          ) : (
                            <FlaskConical className="h-3 w-3" />
                          )}
                          {esAcorde ? 'Acorde' : 'Perfume'}
                        </span>
                        <span className="rounded-full border border-pa-border bg-pa-surface-2 px-2.5 py-0.5 text-[10px] font-semibold text-pa-text-2">
                          {familiaNombre}
                        </span>
                      </div>

                      <h2 className="mt-2 truncate font-serif text-xl font-bold text-pa-text">
                        {capitalizarNombre(f.nombre)}
                      </h2>
                    </div>

                    <span className="shrink-0 rounded-full border border-pa-border bg-pa-surface-2 px-2.5 py-1 text-[11px] font-bold text-pa-gold-light">
                      {esAcorde ? '100% Base' : `${catConc.codigo} ${conc.toFixed(0)}%`}
                    </span>
                  </div>

                  {/* Resumen técnico: Mini barra proporcional pirámide + datos clave */}
                  <div className="space-y-2">
                    <div
                      className="flex h-2 w-full overflow-hidden rounded-full bg-pa-surface-2"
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
                          className="h-full bg-pa-gold"
                          style={{ width: `${pctF}%` }}
                          title={`Fondo ${pctF.toFixed(0)}%`}
                        />
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-pa-text-2 tabular-nums">
                      <span>
                        <span className="font-semibold text-[#FACC15]">S {pctS.toFixed(0)}%</span>
                        {' / '}
                        <span className="font-semibold text-[#F59E0B]">C {pctC.toFixed(0)}%</span>
                        {' / '}
                        <span className="font-semibold text-pa-gold-light">F {pctF.toFixed(0)}%</span>
                      </span>
                      <span>
                        <strong className="text-pa-text">{totalGramos.toFixed(1)} g</strong>
                        {' · '}
                        {f.detalles.length}{' '}
                        {f.detalles.length === 1 ? 'ingrediente' : 'ingredientes'}
                        {' · '}
                        <span className={cantLotes > 0 ? 'font-semibold text-pa-gold-light' : 'text-pa-hint'}>
                          {cantLotes === 0
                            ? 'Sin lotes'
                            : `${cantLotes} ${cantLotes === 1 ? 'lote' : 'lotes'}`}
                        </span>
                      </span>
                    </div>
                  </div>

                  {/* Bitácora discreta (máx 1 línea de notas + hasta 3 chips de tags) */}
                  {(notasLimpias || tagsList.length > 0) && (
                    <div className="space-y-1.5 border-t border-pa-border/50 pt-2.5">
                      {notasLimpias && (
                        <p className="truncate text-xs text-pa-hint">{notasLimpias}</p>
                      )}
                      {tagsList.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5">
                          {tagsList.slice(0, 3).map((tag) => (
                            <span
                              key={tag}
                              className="rounded-full border border-[#453663] bg-[#2A213D] px-2 py-0.5 text-[10px] font-medium text-[#E5C378]"
                            >
                              #{tag}
                            </span>
                          ))}
                          {tagsList.length > 3 && (
                            <span className="text-[10px] font-semibold text-pa-hint">
                              +{tagsList.length - 3}
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Acciones rápidas */}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-pa-border pt-3.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Link
                      href={`/simulador?formula=${f.id}`}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-pa-border bg-pa-surface-2 px-3 py-1.5 text-xs font-semibold text-pa-text transition hover:border-pa-gold-muted hover:text-pa-gold-light"
                    >
                      <Radar className="h-3.5 w-3.5 text-pa-gold" />
                      Simular
                    </Link>

                    <Link
                      href={`/calculadora?formula=${f.id}`}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-pa-gold-muted/60 bg-pa-gold-container/70 px-3 py-1.5 text-xs font-semibold text-pa-gold-light transition hover:border-pa-gold hover:bg-pa-gold-container"
                    >
                      <Calculator className="h-3.5 w-3.5 text-pa-gold" />
                      Calcular Lote
                    </Link>
                  </div>

                  <div className="flex items-center gap-1">
                    <Link
                      href={`/formulacion/${f.id}/editar`}
                      title="Editar fórmula"
                      aria-label={`Editar ${f.nombre}`}
                      className="flex h-8 w-8 items-center justify-center rounded-xl border border-pa-border bg-pa-surface-2 text-pa-text-2 transition hover:border-pa-gold-muted hover:text-pa-gold"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </Link>

                    <button
                      type="button"
                      disabled={idDuplicando !== null}
                      onClick={() => handleDuplicar(f)}
                      title="Duplicar como nueva versión (v2)"
                      aria-label={`Duplicar ${f.nombre} como nueva versión`}
                      className="flex h-8 w-8 items-center justify-center rounded-xl border border-pa-border bg-pa-surface-2 text-pa-text-2 transition hover:border-pa-gold-muted hover:text-pa-gold disabled:opacity-40"
                    >
                      <CopyPlus
                        className={`h-3.5 w-3.5 ${duplicandoEsta ? 'animate-pulse text-pa-gold' : ''}`}
                      />
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setErrorEliminar(null);
                        setFormulaAEliminar(f);
                      }}
                      title="Eliminar fórmula"
                      aria-label={`Eliminar ${f.nombre}`}
                      className="flex h-8 w-8 items-center justify-center rounded-xl border border-pa-border bg-pa-surface-2 text-pa-text-2 transition hover:border-pa-danger-stroke hover:bg-pa-danger-bg hover:text-pa-danger-text"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Modal Propósito de Mezcla (+ Nueva Fórmula) */}
      {modalNuevaAbierto && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="titulo-modal-nueva-formula"
          onClick={() => setModalNuevaAbierto(false)}
        >
          <div
            className="w-full max-w-md rounded-3xl border border-pa-gold-muted bg-pa-dialog p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="pa-overline">ATELIER · PROPÓSITO DE MEZCLA</p>
                <h2
                  id="titulo-modal-nueva-formula"
                  className="mt-1 font-serif text-2xl font-bold text-pa-text"
                >
                  ¿Qué vas a formular?
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setModalNuevaAbierto(false)}
                className="rounded-xl p-2 text-pa-text-2 hover:bg-pa-surface-2 hover:text-pa-text"
                aria-label="Cerrar"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-5 space-y-3">
              <Link
                href="/formulacion/nueva?tipo=PERFUME"
                onClick={() => setModalNuevaAbierto(false)}
                className="flex items-start gap-3.5 rounded-2xl border border-pa-gold-muted/60 bg-pa-surface-2 p-4 transition hover:border-pa-gold hover:bg-pa-gold-container/40"
              >
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-pa-gold-container text-pa-gold">
                  <FlaskConical className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-sm font-bold text-pa-text">Perfume / Fragancia</p>
                  <p className="mt-0.5 text-xs leading-relaxed text-pa-text-2">
                    Fórmula completa con pirámide en Salida, Corazón y Fondo y concentración
                    comercial (EdC, EdT, EdP o Extrait).
                  </p>
                </div>
              </Link>

              <Link
                href="/formulacion/nueva?tipo=ACORDE"
                onClick={() => setModalNuevaAbierto(false)}
                className="flex items-start gap-3.5 rounded-2xl border border-pa-border bg-pa-surface-2 p-4 transition hover:border-[#7C5CBF] hover:bg-[#2D2246]/60"
              >
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#5E498C] bg-[#2D2246] text-[#C4B5FD]">
                  <Layers className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-sm font-bold text-pa-text">Acorde Aromático</p>
                  <p className="mt-0.5 text-xs leading-relaxed text-pa-text-2">
                    Submezcla concentrada (100% base) que luego podés madurar e incorporar como
                    materia prima en futuras fragancias.
                  </p>
                </div>
              </Link>
            </div>
          </div>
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
