'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  Check,
  Package,
  Plus,
  Search,
  X,
} from 'lucide-react';
import type { MateriaPrima } from '@/types/database';
import {
  CATEGORIAS_FILTRO_INVENTARIO,
  estaEnStockBajo,
  normalizarTexto,
} from '@/types/database';
import {
  actualizarNotasYTagsMateriaPrima,
  actualizarUmbralStock,
  eliminarMateriaPrima,
  reponerStock,
} from '@/app/(app)/inventario/actions';
import {
  coincideBusqueda,
  normalizarTag,
  normalizarTextoBusqueda,
} from '@/lib/search-helpers';
import { usePerfumArtData } from '@/components/providers/PerfumArtDataProvider';
import { MateriaPrimaCard } from './MateriaPrimaCard';
import { ReponerStockModal } from './ReponerStockModal';
import { EliminarMateriaPrimaModal } from './EliminarMateriaPrimaModal';

interface InventarioClientProps {
  materiasIniciales?: MateriaPrima[];
  soloCriticosInicial?: boolean;
}

export function InventarioClient({
  materiasIniciales: materiasProp,
  soloCriticosInicial = false,
}: InventarioClientProps = {}) {
  const { materiasPrimas, refreshData } = usePerfumArtData();
  const materiasIniciales = materiasProp ?? materiasPrimas;
  const [busqueda, setBusqueda] = useState('');
  const [categoriaActual, setCategoriaActual] = useState<string>('Todos');
  const [tagFiltro, setTagFiltro] = useState<string | null>(null);
  const [soloCriticos, setSoloCriticos] = useState(soloCriticosInicial);
  const [idsExpandidos, setIdsExpandidos] = useState<Set<number>>(new Set());

  const [mpAReponer, setMpAReponer] = useState<MateriaPrima | null>(null);
  const [mpAEliminar, setMpAEliminar] = useState<MateriaPrima | null>(null);
  const [toast, setToast] = useState<{ tipo: 'ok' | 'error'; texto: string } | null>(null);

  const mostrarToast = (tipo: 'ok' | 'error', texto: string) => {
    setToast({ tipo, texto });
    window.setTimeout(() => {
      setToast((prev) => (prev?.texto === texto ? null : prev));
    }, 3500);
  };

  const cantidadCriticos = useMemo(
    () => materiasIniciales.filter((mp) => estaEnStockBajo(mp)).length,
    [materiasIniciales]
  );

  // Palabras clave propias del usuario presentes en sus materias primas
  const tagsDisponibles = useMemo(() => {
    const mapa = new Map<string, { label: string; count: number }>();
    for (const mp of materiasIniciales) {
      for (const raw of mp.tags ?? []) {
        const limpio = normalizarTag(raw);
        if (!limpio) continue;
        const key = normalizarTextoBusqueda(limpio);
        const prev = mapa.get(key);
        if (prev) {
          prev.count += 1;
        } else {
          mapa.set(key, { label: limpio, count: 1 });
        }
      }
    }
    return Array.from(mapa.values())
      .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, 'es'))
      .slice(0, 14)
      .map((item) => item.label);
  }, [materiasIniciales]);

  const listaFiltrada = useMemo(() => {
    const catNorm = normalizarTexto(categoriaActual);
    const tagNorm = tagFiltro ? normalizarTextoBusqueda(tagFiltro) : null;

    return materiasIniciales.filter((mp) => {
      if (soloCriticos && !estaEnStockBajo(mp)) return false;

      if (tagNorm) {
        const tieneTag = (mp.tags ?? []).some(
          (t) => normalizarTextoBusqueda(t) === tagNorm
        );
        if (!tieneTag) return false;
      }

      const coincideTexto = coincideBusqueda(busqueda, [
        mp.nombre,
        mp.tipo_materia_prima,
        mp.familia_olfativa,
        mp.estrato_piramide,
        mp.numero_lote_proveedor,
        mp.notas,
        ...(mp.tags ?? []),
      ]);
      if (!coincideTexto) return false;

      if (catNorm === 'todos') return true;
      const nombre = normalizarTexto(mp.nombre);
      const familia = normalizarTexto(mp.familia_olfativa);
      const tipo = normalizarTexto(mp.tipo_materia_prima);
      if (catNorm === 'solventes') {
        return (
          tipo.includes('solvente') ||
          tipo.includes('alcohol') ||
          nombre.includes('alcohol') ||
          nombre.includes('dpg') ||
          nombre.includes('tec') ||
          nombre.includes('ipm')
        );
      }
      if (catNorm === 'antioxidantes') {
        return (
          tipo.includes('antioxidante') ||
          nombre.includes('bht') ||
          nombre.includes('tocoferol') ||
          nombre.includes('vitamina e')
        );
      }
      const raizCat = catNorm.endsWith('s') ? catNorm.slice(0, -1) : catNorm;
      return familia.includes(raizCat) || tipo.includes(raizCat) || nombre.includes(raizCat);
    });
  }, [materiasIniciales, busqueda, categoriaActual, tagFiltro, soloCriticos]);

  const toggleExpand = (id: number) => {
    setIdsExpandidos((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleGuardarUmbral = async (mp: MateriaPrima, nuevoUmbral: number) => {
    const res = await actualizarUmbralStock(mp.id, nuevoUmbral);
    if (res.ok) {
      mostrarToast('ok', `✓ Umbral mínimo de ${mp.nombre} actualizado a ${nuevoUmbral.toFixed(1)} g`);
      void refreshData();
    } else {
      mostrarToast('error', res.error ?? 'Error al actualizar umbral');
    }
  };

  const handleGuardarNotasYTags = async (
    mp: MateriaPrima,
    notas: string | null,
    tags: string[]
  ): Promise<boolean> => {
    const res = await actualizarNotasYTagsMateriaPrima(mp.id, { notas, tags });
    if (res.ok) {
      mostrarToast('ok', `✓ Notas y palabras clave de ${mp.nombre} guardadas`);
      void refreshData();
      return true;
    }
    mostrarToast('error', res.error ?? 'Error al guardar notas y palabras clave');
    return false;
  };

  const handleConfirmReponer = async (id: number, cantidad: number): Promise<string | null> => {
    const res = await reponerStock(id, cantidad);
    if (res.ok) {
      mostrarToast('ok', `✓ Stock actualizado: +${cantidad.toFixed(1)} g`);
      void refreshData();
      return null;
    }
    return res.error ?? 'Error al reponer stock';
  };

  const handleConfirmEliminar = async (id: number): Promise<string | null> => {
    const nombre = mpAEliminar?.nombre ?? 'Insumo';
    const res = await eliminarMateriaPrima(id);
    if (res.ok) {
      mostrarToast('ok', `✓ ${nombre} retirada del boticario`);
      void refreshData();
      return null;
    }
    return res.error ?? 'Error al eliminar';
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

      {/* Cabecera + Métricas + CTA */}
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="pa-overline">BOTICARIO · MATERIAS PRIMAS</p>
          <h1 className="mt-1 font-serif text-3xl font-bold text-pa-text">
            Inventario de Laboratorio
          </h1>
          <div className="mt-2 flex flex-wrap items-center gap-2.5">
            <span className="text-sm font-medium text-pa-text-2">
              {listaFiltrada.length}{' '}
              {listaFiltrada.length === 1 ? 'materia disponible' : 'materias disponibles'}
            </span>

            {cantidadCriticos > 0 && (
              <button
                type="button"
                onClick={() => setSoloCriticos((v) => !v)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold transition ${
                  soloCriticos
                    ? 'border-pa-danger-stroke bg-pa-danger-stroke text-white'
                    : 'border-pa-danger-stroke bg-pa-danger-bg text-pa-danger-text hover:brightness-110'
                }`}
              >
                <AlertTriangle className="h-3.5 w-3.5" />
                {soloCriticos
                  ? `✓ ${cantidadCriticos} críticos (ver todos)`
                  : `${cantidadCriticos} críticos`}
              </button>
            )}
          </div>
        </div>

        <Link
          href="/inventario/nueva"
          className="pa-btn-primary inline-flex items-center justify-center gap-2 px-5 py-3 text-sm"
        >
          <Plus className="h-4 w-4" />
          Nueva Materia Prima
        </Link>
      </header>

      {/* Buscador en tiempo real */}
      <div className="relative">
        <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-pa-gold-muted" />
        <input
          type="search"
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
          placeholder="Buscar por nombre, familia, notas olfativas, #palabras clave o lote..."
          className="pa-input w-full py-3 pl-11 pr-10 text-sm"
          aria-label="Buscar en inventario"
        />
        {(busqueda || soloCriticos || tagFiltro) && (
          <button
            type="button"
            onClick={() => {
              setBusqueda('');
              setTagFiltro(null);
              setSoloCriticos(false);
            }}
            className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1 text-pa-text-2 hover:bg-pa-surface hover:text-pa-text"
            aria-label="Limpiar búsqueda"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Chips horizontales de filtro por categoría */}
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
        {CATEGORIAS_FILTRO_INVENTARIO.map((cat) => {
          const activo = categoriaActual === cat;
          return (
            <button
              key={cat}
              type="button"
              onClick={() => {
                setSoloCriticos(false);
                setCategoriaActual(cat);
              }}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
                activo
                  ? 'border-pa-gold bg-pa-gold-container text-pa-gold-light'
                  : 'border-pa-border bg-pa-surface text-pa-text-2 hover:border-pa-outline hover:text-pa-text'
              }`}
            >
              {activo && <Check className="h-3.5 w-3.5 text-pa-gold" />}
              {cat}
            </button>
          );
        })}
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
                <span>#{tag}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Listado de tarjetas */}
      {listaFiltrada.length === 0 ? (
        <div className="pa-card flex flex-col items-center justify-center px-6 py-12 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-pa-surface-2 text-pa-gold-muted">
            <Package className="h-7 w-7" />
          </div>
          <h2 className="mt-4 font-serif text-xl font-bold text-pa-text">
            No se encontraron materias primas
          </h2>
          <p className="mt-1 max-w-sm text-sm text-pa-text-2">
            {materiasIniciales.length === 0
              ? 'Tu boticario todavía no tiene insumos cargados. Registrá la primera materia prima para comenzar.'
              : 'Probá limpiar los filtros o buscar con otras palabras clave.'}
          </p>
          {(busqueda || categoriaActual !== 'Todos' || soloCriticos || tagFiltro) && (
            <button
              type="button"
              onClick={() => {
                setBusqueda('');
                setCategoriaActual('Todos');
                setTagFiltro(null);
                setSoloCriticos(false);
              }}
              className="pa-btn-outline mt-4 px-4 py-2 text-xs"
            >
              Ver todas las materias primas
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {listaFiltrada.map((mp) => (
            <MateriaPrimaCard
              key={mp.id}
              mp={mp}
              expandido={idsExpandidos.has(mp.id)}
              onToggleExpand={() => toggleExpand(mp.id)}
              onReponer={() => setMpAReponer(mp)}
              onEliminar={() => setMpAEliminar(mp)}
              onGuardarUmbral={(nuevoUmbral) => handleGuardarUmbral(mp, nuevoUmbral)}
              onGuardarNotasYTags={(notas, tags) =>
                handleGuardarNotasYTags(mp, notas, tags)
              }
            />
          ))}
        </div>
      )}

      {/* Modales */}
      <ReponerStockModal
        mp={mpAReponer}
        onClose={() => setMpAReponer(null)}
        onConfirm={handleConfirmReponer}
      />
      <EliminarMateriaPrimaModal
        mp={mpAEliminar}
        onClose={() => setMpAEliminar(null)}
        onConfirm={handleConfirmEliminar}
      />
    </div>
  );
}
