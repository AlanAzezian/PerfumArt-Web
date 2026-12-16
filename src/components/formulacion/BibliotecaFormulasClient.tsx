'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  Anchor,
  Calculator,
  Check,
  Compass,
  Copy,
  FlaskConical,
  Heart,
  MoreVertical,
  Package,
  Pencil,
  Plus,
  Scale,
  Search,
  SlidersHorizontal,
  Sun,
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
import { useAccessibility } from '@/components/providers/AccessibilityProvider';

type FiltroTipo = 'TODOS' | TipoFormulacion;

const FILTROS_TIPO: { id: FiltroTipo; label: string }[] = [
  { id: 'TODOS', label: 'Todos' },
  { id: 'PERFUME', label: 'Perfumes' },
  { id: 'ACORDE', label: 'Acordes' },
];

export function BibliotecaFormulasClient() {
  const router = useRouter();
  const { modoClaro } = useAccessibility();
  const {
    formulas,
    materiasPrimas,
    familiasOlfativas,
    lotes,
    refreshData,
  } = usePerfumArtData();

  const [busqueda, setBusqueda] = useState('');
  const [filtroTipo, setFiltroTipo] = useState<FiltroTipo>('TODOS');
  const [filtroFamiliaId, setFiltroFamiliaId] = useState<number | null>(null);
  const [tagFiltro, setTagFiltro] = useState<string | null>(null);
  const [panelTagsAbierto, setPanelTagsAbierto] = useState(false);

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

  // Familias olfativas presentes en las fórmulas del usuario (para chips directos)
  const familiasPresentes = useMemo(() => {
    const conteo = new Map<number, { id: number; nombre: string; count: number }>();
    for (const f of formulas) {
      const nombre = mapaFamilias.get(f.id_familia);
      if (!nombre) continue;
      const prev = conteo.get(f.id_familia);
      if (prev) prev.count += 1;
      else conteo.set(f.id_familia, { id: f.id_familia, nombre, count: 1 });
    }
    return Array.from(conteo.values()).sort(
      (a, b) => b.count - a.count || a.nombre.localeCompare(b.nombre, 'es')
    );
  }, [formulas, mapaFamilias]);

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
      .slice(0, 18)
      .map((item) => item.label);
  }, [formulas]);

  const formulasFiltradas = useMemo(() => {
    const tagNorm = tagFiltro ? normalizarTextoBusqueda(tagFiltro) : null;

    return formulas.filter((f) => {
      if (filtroTipo !== 'TODOS' && f.tipo !== filtroTipo) return false;
      if (filtroFamiliaId !== null && f.id_familia !== filtroFamiliaId) return false;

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
    filtroFamiliaId !== null ||
    tagFiltro !== null;

  const limpiarFiltros = () => {
    setBusqueda('');
    setFiltroTipo('TODOS');
    setFiltroFamiliaId(null);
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

  // Clases adaptadas a Dark Luxury (por defecto) y Modo Claro (accesibilidad)
  const chipInactivoCls = modoClaro
    ? 'border-pa-border bg-pa-surface text-pa-text hover:border-pa-gold-muted hover:text-pa-gold-light'
    : 'border-[#453663] bg-[#1E162D] text-[#E8E2F4] hover:border-[#6A5694] hover:text-white';

  const chipActivoCls =
    'border-[#D4AF37] bg-[#D4AF37] text-[#120C1C] font-semibold shadow-xs';

  const btnAcordeCls = modoClaro
    ? 'border-pa-border bg-pa-surface text-pa-text hover:border-[#7C3AED] hover:text-[#6D28D9]'
    : 'border-[#493A69] bg-[#1E162D] text-[#F5F0FA] hover:border-[#9F7AEA] hover:text-white';

  const btnAccionTarjetaCls = modoClaro
    ? 'inline-flex items-center gap-2 rounded-lg border border-pa-border bg-pa-surface-2 px-3.5 py-2 text-sm font-medium text-pa-text transition-colors hover:border-pa-gold hover:text-pa-gold-light'
    : 'inline-flex items-center gap-2 rounded-lg border border-[#453663] bg-[#181126] px-3.5 py-2 text-sm font-medium text-[#F5F0FA] transition-colors hover:border-[#D4AF37] hover:text-[#F3D27A]';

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

      {/* 1. Cabecera y barra de acciones */}
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p
            className={`text-[11px] font-bold uppercase tracking-[0.14em] ${
              modoClaro ? 'text-pa-gold' : 'text-[#D4AF37]'
            }`}
          >
            ATELIER DE CREACIÓN · BIBLIOTECA
          </p>
          <div className="mt-1.5 flex flex-wrap items-center gap-3">
            <h1
              className={`font-serif text-3xl font-bold tracking-tight ${
                modoClaro ? 'text-pa-text' : 'text-white'
              }`}
            >
              Fórmulas
            </h1>
            <span
              className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-semibold tabular-nums ${
                modoClaro
                  ? 'border-[#C9A652] bg-[#F5EBD3] text-[#7A5A0D]'
                  : 'border-[#6B5627] bg-[#2B2218] text-[#F3D27A]'
              }`}
            >
              {metricas.perfumes} {metricas.perfumes === 1 ? 'Perfume' : 'Perfumes'} ·{' '}
              {metricas.acordes} {metricas.acordes === 1 ? 'Acorde' : 'Acordes'}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            href="/formulacion/nueva?tipo=PERFUME"
            className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[#D4AF37] px-5 py-2.5 text-sm font-semibold text-[#120C1C] shadow-sm transition hover:brightness-110 active:scale-[0.99]"
          >
            <Plus className="h-4 w-4 stroke-[2.5]" />
            Perfume
          </Link>
          <Link
            href="/formulacion/nueva?tipo=ACORDE"
            className={`inline-flex items-center justify-center gap-1.5 rounded-full border px-5 py-2.5 text-sm font-semibold transition active:scale-[0.99] ${btnAcordeCls}`}
          >
            <Plus className={`h-4 w-4 ${modoClaro ? 'text-[#7C3AED]' : 'text-[#C4B5FD]'}`} />
            Acorde
          </Link>
        </div>
      </header>

      {/* 2. Buscador ancho completo + fila directa de filtros legibles */}
      <div className="space-y-3">
        <div className="relative w-full">
          <Search
            className={`pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 ${
              modoClaro ? 'text-pa-gold' : 'text-[#D4AF37]'
            }`}
          />
          <input
            type="search"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Buscar por nombre, nota, ingrediente o tag..."
            className={`pa-input w-full rounded-full py-3 pl-11 text-sm ${
              tagsDisponibles.length > 0 ? 'pr-20' : 'pr-11'
            }`}
            aria-label="Buscar fórmulas y acordes"
          />
          <div className="absolute right-2.5 top-1/2 flex -translate-y-1/2 items-center gap-1">
            {busqueda && (
              <button
                type="button"
                onClick={() => setBusqueda('')}
                className={`flex h-8 w-8 items-center justify-center rounded-full transition ${
                  modoClaro
                    ? 'text-pa-text-2 hover:bg-pa-surface hover:text-pa-text'
                    : 'text-[#D8CFE8] hover:bg-[#1E162D] hover:text-white'
                }`}
                aria-label="Limpiar búsqueda"
              >
                <X className="h-4 w-4" />
              </button>
            )}
            {tagsDisponibles.length > 0 && (
              <button
                type="button"
                onClick={() => setPanelTagsAbierto((prev) => !prev)}
                aria-expanded={panelTagsAbierto}
                aria-controls="panel-tags-biblioteca"
                title="Filtrar por palabras clave (tags)"
                aria-label="Filtrar por palabras clave"
                className={`relative flex h-8 w-8 items-center justify-center rounded-full border transition ${
                  panelTagsAbierto || tagFiltro !== null
                    ? 'border-[#D4AF37] bg-[#D4AF37]/20 text-[#F3D27A]'
                    : modoClaro
                      ? 'border-transparent text-pa-text-2 hover:border-pa-border hover:bg-pa-surface hover:text-pa-text'
                      : 'border-transparent text-[#D8CFE8] hover:border-[#453663] hover:bg-[#1E162D] hover:text-white'
                }`}
              >
                <SlidersHorizontal className="h-4 w-4" />
                {tagFiltro !== null && (
                  <span
                    className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full border border-[#120C1C] bg-[#D4AF37]"
                    aria-hidden="true"
                  />
                )}
              </button>
            )}
          </div>
        </div>

        {/* Panel desplegable de palabras clave (tags) del usuario */}
        {panelTagsAbierto && tagsDisponibles.length > 0 && (
          <div
            id="panel-tags-biblioteca"
            className={`flex flex-wrap items-center gap-2 rounded-2xl border p-3.5 ${
              modoClaro
                ? 'border-pa-border bg-pa-surface'
                : 'border-[#3B2E58] bg-[#1E162D]'
            }`}
          >
            <span
              className={`mr-1 text-xs font-semibold uppercase tracking-wider ${
                modoClaro ? 'text-pa-text-2' : 'text-[#B9AECB]'
              }`}
            >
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
                  className={`inline-flex items-center rounded-md border px-2.5 py-1 text-xs font-medium transition ${
                    activo
                      ? chipActivoCls
                      : modoClaro
                        ? 'border-pa-border bg-pa-surface-2 text-pa-text hover:border-pa-gold-muted'
                        : 'border-[#453663] bg-[#261D3A] text-[#DED6EE] hover:border-[#D4AF37] hover:text-[#F3D27A]'
                  }`}
                >
                  #{tag}
                </button>
              );
            })}
          </div>
        )}

        {/* Fila directa de chips de filtro: Tipo + separador + Familias olfativas */}
        <div className="flex flex-wrap items-center gap-2">
          {FILTROS_TIPO.map((f) => {
            const activo = filtroTipo === f.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => setFiltroTipo(f.id)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-sm transition ${
                  activo ? chipActivoCls : `${chipInactivoCls} font-medium`
                }`}
              >
                {activo && <Check className="h-3.5 w-3.5 stroke-[2.5]" />}
                {f.label}
              </button>
            );
          })}

          {familiasPresentes.length > 0 && (
            <>
              <span
                className={`mx-1 h-5 w-px ${modoClaro ? 'bg-pa-border' : 'bg-[#362850]'}`}
                aria-hidden="true"
              />
              {familiasPresentes.map((fam) => {
                const activo = filtroFamiliaId === fam.id;
                return (
                  <button
                    key={fam.id}
                    type="button"
                    onClick={() => setFiltroFamiliaId(activo ? null : fam.id)}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-sm transition ${
                      activo ? chipActivoCls : `${chipInactivoCls} font-medium`
                    }`}
                  >
                    {activo && <Check className="h-3.5 w-3.5 stroke-[2.5]" />}
                    {fam.nombre}
                  </button>
                );
              })}
            </>
          )}

          {tagFiltro && (
            <button
              type="button"
              onClick={() => setTagFiltro(null)}
              className={`inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-xs font-semibold transition ${chipActivoCls}`}
              title="Quitar filtro de tag"
            >
              #{tagFiltro}
              <X className="h-3.5 w-3.5" />
            </button>
          )}

          {hayFiltrosActivos && (
            <button
              type="button"
              onClick={limpiarFiltros}
              className={`ml-auto inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                modoClaro
                  ? 'border-pa-border bg-pa-surface text-pa-text-2 hover:border-pa-gold hover:text-pa-gold-light'
                  : 'border-[#453663] bg-[#181126] text-[#E8E2F4] hover:border-[#D4AF37] hover:text-[#F3D27A]'
              }`}
            >
              <X className="h-3.5 w-3.5" />
              Limpiar filtros
            </button>
          )}
        </div>
      </div>

      {/* 3. Grilla de Tarjetas de Fórmulas o Estado vacío */}
      {formulasFiltradas.length === 0 ? (
        <div
          className={`flex flex-col items-center justify-center rounded-2xl border px-6 py-14 text-center ${
            modoClaro
              ? 'border-pa-border bg-pa-surface'
              : 'border-[#3B2E58] bg-[#1E162D]'
          }`}
        >
          <div
            className={`flex h-14 w-14 items-center justify-center rounded-2xl border ${
              modoClaro
                ? 'border-[#C9A652] bg-[#F5EBD3] text-[#9C7618]'
                : 'border-[#6B5627] bg-[#2B2218] text-[#E5C158]'
            }`}
          >
            <FlaskConical className="h-7 w-7" />
          </div>
          <h2
            className={`mt-4 font-serif text-2xl font-bold ${
              modoClaro ? 'text-pa-text' : 'text-white'
            }`}
          >
            {formulas.length === 0
              ? 'Tu biblioteca aún está vacía'
              : 'No se encontraron fórmulas con esos filtros'}
          </h2>
          <p
            className={`mt-1.5 max-w-md text-sm leading-relaxed ${
              modoClaro ? 'text-pa-text-2' : 'text-[#D8CFE8]'
            }`}
          >
            {formulas.length === 0
              ? 'Diseñá tu primer Perfume o Acorde Aromático para simular su pirámide olfativa y calcular lotes de producción.'
              : 'Probá limpiar los filtros o buscar por el nombre, notas, tags o ingredientes de otra creación.'}
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
            {hayFiltrosActivos && formulas.length > 0 && (
              <button
                type="button"
                onClick={limpiarFiltros}
                className={`inline-flex items-center gap-1.5 rounded-full border px-4 py-2.5 text-sm font-semibold transition ${
                  modoClaro
                    ? 'border-pa-border bg-pa-surface-2 text-pa-text hover:border-pa-gold'
                    : 'border-[#453663] bg-[#181126] text-[#F5F0FA] hover:border-[#D4AF37] hover:text-[#F3D27A]'
                }`}
              >
                <X className="h-4 w-4" />
                Limpiar filtros
              </button>
            )}
            <Link
              href="/formulacion/nueva?tipo=PERFUME"
              className="inline-flex items-center gap-1.5 rounded-full bg-[#D4AF37] px-5 py-2.5 text-sm font-semibold text-[#120C1C] transition hover:brightness-110"
            >
              <Plus className="h-4 w-4 stroke-[2.5]" />
              Perfume
            </Link>
            <Link
              href="/formulacion/nueva?tipo=ACORDE"
              className={`inline-flex items-center gap-1.5 rounded-full border px-5 py-2.5 text-sm font-semibold transition ${btnAcordeCls}`}
            >
              <Plus className={`h-4 w-4 ${modoClaro ? 'text-[#7C3AED]' : 'text-[#C4B5FD]'}`} />
              Acorde
            </Link>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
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
            const tagsList = Array.isArray(f.tags) ? f.tags : [];
            const duplicandoEsta = idDuplicando === f.id;
            const menuAbierto = menuAbiertoId === f.id;
            const nombreFormateado = capitalizarNombre(f.nombre);

            return (
              <article
                key={f.id}
                className={`relative flex flex-col justify-between gap-4 rounded-2xl border p-5 transition-colors sm:p-6 ${
                  modoClaro
                    ? 'border-pa-border bg-pa-surface shadow-xs hover:border-pa-gold-muted'
                    : 'border-[#3B2E58] bg-[#1E162D] hover:border-[#5A4684]'
                } ${menuAbierto ? 'z-20' : 'z-0'}`}
              >
                <div className="space-y-4">
                  {/* 1. Fila superior de badges */}
                  <div className="flex flex-wrap items-center gap-2">
                    {/* Badge de Tipo: PERFUME (dorado) o ACORDE (violeta) */}
                    <span
                      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold uppercase tracking-wider ${
                        esAcorde
                          ? modoClaro
                            ? 'border-[#A78BFA] bg-[#F3E8FF] text-[#5B21B6]'
                            : 'border-[#9F7AEA]/75 bg-[#352259] text-[#DDD6FE]'
                          : modoClaro
                            ? 'border-[#D9A74A] bg-[#FEF3C7] text-[#854D0E]'
                            : 'border-[#7A6128] bg-[#352A18] text-[#F3D27A]'
                      }`}
                    >
                      {esAcorde ? 'ACORDE' : 'PERFUME'}
                    </span>

                    {/* Badge de Concentración */}
                    <span
                      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                        esAcorde
                          ? modoClaro
                            ? 'border-[#A78BFA] bg-[#EDE9FE] text-[#6D28D9]'
                            : 'border-[#7C5AC2]/60 bg-[#291C45] text-[#C4B5FD]'
                          : modoClaro
                            ? 'border-[#C9A652] bg-[#FBF3E0] text-[#7A5A0D]'
                            : 'border-[#6B5627] bg-[#2D2418] text-[#E5C158]'
                      }`}
                    >
                      {esAcorde ? '100% Base' : `${catConc.codigo} ${conc.toFixed(0)}%`}
                    </span>

                    {/* Badge de Familia Olfativa */}
                    <span
                      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${
                        modoClaro
                          ? 'border-pa-border bg-pa-surface-2 text-pa-text'
                          : 'border-[#493A69] bg-[#291F3D] text-[#E5DFF0]'
                      }`}
                    >
                      {familiaNombre}
                    </span>
                  </div>

                  {/* 2. Nombre de la fórmula (grande y protagonista) */}
                  <h2
                    className={`font-serif text-2xl font-bold leading-snug ${
                      modoClaro ? 'text-pa-text' : 'text-white'
                    }`}
                  >
                    {nombreFormateado}
                  </h2>

                  {/* 3. Fila de métricas clave */}
                  <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-sm">
                    <span
                      className={`inline-flex items-center gap-1.5 font-medium tabular-nums ${
                        modoClaro ? 'text-pa-text' : 'text-[#F5F0FA]'
                      }`}
                    >
                      <FlaskConical
                        className={`h-4 w-4 shrink-0 ${
                          modoClaro ? 'text-pa-gold' : 'text-[#E5C158]'
                        }`}
                      />
                      {f.detalles.length}{' '}
                      {f.detalles.length === 1 ? 'Insumo' : 'Insumos'}
                    </span>

                    <span
                      className={`inline-flex items-center gap-1.5 tabular-nums ${
                        modoClaro ? 'text-pa-text-2' : 'text-[#D8CFE8]'
                      }`}
                    >
                      <Package
                        className={`h-4 w-4 shrink-0 ${
                          modoClaro ? 'text-pa-gold' : 'text-[#E5C158]'
                        }`}
                      />
                      {cantLotes}{' '}
                      {cantLotes === 1 ? 'Lote elaborado' : 'Lotes elaborados'}
                    </span>

                    <span
                      className={`inline-flex items-center gap-1.5 tabular-nums ${
                        modoClaro ? 'text-pa-text-2' : 'text-[#D8CFE8]'
                      }`}
                    >
                      <Scale
                        className={`h-4 w-4 shrink-0 ${
                          modoClaro ? 'text-pa-gold' : 'text-[#E5C158]'
                        }`}
                      />
                      {totalGramos.toFixed(2)} g total
                    </span>
                  </div>

                  {/* 4. Composición Piramidal (3 píldoras limpias, sin barra horizontal) */}
                  <div className="space-y-2">
                    <p
                      className={`text-[11px] font-semibold uppercase tracking-wider ${
                        modoClaro ? 'text-pa-text-2' : 'text-[#B9AECB]'
                      }`}
                    >
                      COMPOSICIÓN PIRAMIDAL
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm font-medium tabular-nums ${
                          modoClaro
                            ? 'border-pa-border bg-pa-surface-2 text-pa-text'
                            : 'border-[#3B2E58] bg-[#161024] text-[#F5F0FA]'
                        }`}
                      >
                        <Sun
                          className={`h-4 w-4 shrink-0 ${
                            modoClaro ? 'text-[#B45309]' : 'text-[#F5D67B]'
                          }`}
                        />
                        Salida: {pctS.toFixed(0)}%
                      </span>

                      <span
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm font-medium tabular-nums ${
                          modoClaro
                            ? 'border-pa-border bg-pa-surface-2 text-pa-text'
                            : 'border-[#3B2E58] bg-[#161024] text-[#F5F0FA]'
                        }`}
                      >
                        <Heart
                          className={`h-4 w-4 shrink-0 ${
                            modoClaro ? 'text-[#C2410C]' : 'text-[#F59E0B]'
                          }`}
                        />
                        Corazón: {pctC.toFixed(0)}%
                      </span>

                      <span
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm font-medium tabular-nums ${
                          modoClaro
                            ? 'border-pa-border bg-pa-surface-2 text-pa-text'
                            : 'border-[#3B2E58] bg-[#161024] text-[#F5F0FA]'
                        }`}
                      >
                        <Anchor
                          className={`h-4 w-4 shrink-0 ${
                            modoClaro ? 'text-[#854D0E]' : 'text-[#D4AF37]'
                          }`}
                        />
                        Fondo: {pctF.toFixed(0)}%
                      </span>
                    </div>
                  </div>

                  {/* 5. Fila de Tags / Palabras clave (solo si existen) */}
                  {tagsList.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      {tagsList.map((tag) => {
                        const esTagActivo =
                          tagFiltro !== null &&
                          normalizarTextoBusqueda(tagFiltro) ===
                            normalizarTextoBusqueda(tag);
                        return (
                          <button
                            key={tag}
                            type="button"
                            onClick={() => setTagFiltro(esTagActivo ? null : tag)}
                            title={`Filtrar por #${tag}`}
                            className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                              esTagActivo
                                ? chipActivoCls
                                : modoClaro
                                  ? 'border-pa-border bg-pa-surface-2 text-pa-text hover:border-pa-gold-muted'
                                  : 'border-[#453663] bg-[#261D3A] text-[#DED6EE] hover:border-[#D4AF37] hover:text-[#F3D27A]'
                            }`}
                          >
                            #{tag}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* 6. Fila inferior de botones de acción (con texto claro) */}
                <div
                  className={`flex flex-wrap items-center gap-2 border-t pt-4 ${
                    modoClaro ? 'border-pa-border' : 'border-[#362850]/80'
                  }`}
                >
                  <Link
                    href={`/simulador?formula=${f.id}`}
                    className={btnAccionTarjetaCls}
                  >
                    <Compass
                      className={`h-4 w-4 shrink-0 ${
                        modoClaro ? 'text-pa-gold' : 'text-[#E5C158]'
                      }`}
                    />
                    Simular
                  </Link>

                  <Link
                    href={`/calculadora?formula=${f.id}`}
                    className={btnAccionTarjetaCls}
                  >
                    <Calculator
                      className={`h-4 w-4 shrink-0 ${
                        modoClaro ? 'text-pa-gold' : 'text-[#E5C158]'
                      }`}
                    />
                    Calcular
                  </Link>

                  <Link
                    href={`/formulacion/${f.id}/editar`}
                    className={btnAccionTarjetaCls}
                  >
                    <Pencil
                      className={`h-4 w-4 shrink-0 ${
                        modoClaro ? 'text-pa-gold' : 'text-[#E5C158]'
                      }`}
                    />
                    Editar
                  </Link>

                  <div
                    className="relative ml-auto"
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
                      className={`inline-flex h-9 w-9 items-center justify-center rounded-lg border transition-colors ${
                        menuAbierto
                          ? 'border-[#D4AF37] bg-[#D4AF37]/15 text-[#F3D27A]'
                          : modoClaro
                            ? 'border-pa-border bg-pa-surface-2 text-pa-text hover:border-pa-gold hover:text-pa-gold-light'
                            : 'border-[#453663] bg-[#181126] text-[#F5F0FA] hover:border-[#D4AF37] hover:text-[#F3D27A]'
                      }`}
                    >
                      <MoreVertical className="h-4 w-4" />
                    </button>

                    {menuAbierto && (
                      <div
                        role="menu"
                        className={`absolute right-0 top-11 z-30 w-48 rounded-xl border p-1.5 shadow-2xl ${
                          modoClaro
                            ? 'border-pa-border bg-pa-dialog'
                            : 'border-[#453663] bg-[#161024]'
                        }`}
                      >
                        <button
                          type="button"
                          role="menuitem"
                          disabled={idDuplicando !== null}
                          onClick={() => handleDuplicar(f)}
                          className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm font-medium transition-colors disabled:opacity-40 ${
                            modoClaro
                              ? 'text-pa-text hover:bg-pa-surface-2 hover:text-pa-gold-light'
                              : 'text-[#F5F0FA] hover:bg-[#1E162D] hover:text-[#F3D27A]'
                          }`}
                        >
                          <Copy
                            className={`h-4 w-4 shrink-0 ${
                              duplicandoEsta
                                ? 'animate-pulse text-[#D4AF37]'
                                : modoClaro
                                  ? 'text-pa-gold'
                                  : 'text-[#E5C158]'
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
                          className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm font-medium text-pa-danger-text transition-colors hover:bg-pa-danger-bg"
                        >
                          <Trash2 className="h-4 w-4 shrink-0" />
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

      {/* Modal Eliminar Fórmula (Dark Luxury / Accesible, sin window.confirm) */}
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
