'use client';

import { useMemo, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Anchor,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Droplets,
  Heart,
  Layers,
  Plus,
  Save,
  Search,
  Sun,
  X,
} from 'lucide-react';
import type {
  Formula,
  FormulaDetalle,
  InsumoADescontarPayload,
  MateriaPrima,
} from '@/types/database';
import {
  CONCENTRACION_PRESETS,
  DENSIDAD_ALCOHOL,
  DENSIDAD_ESENCIA,
  DENSIDAD_SOLVENTE_SIN_ALCOHOL,
  capitalizarNombre,
  esSolventeAlcoholico,
  normalizarTexto,
  obtenerCategoriaConcentracion,
} from '@/types/database';
import { producirLote } from '@/app/(app)/calculadora/actions';
import { coincideFormulaConBusqueda } from '@/lib/search-helpers';
import { usePerfumArtData } from '@/components/providers/PerfumArtDataProvider';
import {
  VerificacionStockModal,
  type ItemVerificacionStock,
} from './VerificacionStockModal';
import {
  ConfirmarLoteModal,
  type EstadoInicialLote,
} from './ConfirmarLoteModal';

export interface FormulaCalculadora extends Formula {
  detalles: FormulaDetalle[];
}

interface CalculadoraClientProps {
  formulas: FormulaCalculadora[];
  materiasPrimas: MateriaPrima[];
  idInicial: number | null;
}

const VOLUMENES_PRESET = [30, 50, 100, 250] as const;
const CUSTOM_PRESETS_KEY = 'perfumart_frascos_custom_v1';
const CUSTOM_PRESETS_EVENT = 'perfumart:frascos-custom-updated';
const MAX_CUSTOM_PRESETS = 4;
const MIN_VOLUMEN_CUSTOM = 1;
const MAX_VOLUMEN_CUSTOM = 10000;
const EMPTY_CUSTOM_PRESETS: number[] = [];

let cachedPresetsRaw: string | null = null;
let cachedPresetsValue: number[] = EMPTY_CUSTOM_PRESETS;

function parseCustomPresets(raw: string | null): number[] {
  if (!raw) return EMPTY_CUSTOM_PRESETS;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return EMPTY_CUSTOM_PRESETS;
    const limpios: number[] = [];
    for (const item of parsed) {
      const n = Number(item);
      if (
        Number.isFinite(n) &&
        n >= MIN_VOLUMEN_CUSTOM &&
        n <= MAX_VOLUMEN_CUSTOM &&
        !(VOLUMENES_PRESET as readonly number[]).includes(n) &&
        !limpios.includes(n)
      ) {
        limpios.push(n);
        if (limpios.length >= MAX_CUSTOM_PRESETS) break;
      }
    }
    return limpios.length > 0 ? limpios : EMPTY_CUSTOM_PRESETS;
  } catch {
    return EMPTY_CUSTOM_PRESETS;
  }
}

function getCustomPresetsSnapshot(): number[] {
  if (typeof window === 'undefined') return EMPTY_CUSTOM_PRESETS;
  try {
    const raw = window.localStorage.getItem(CUSTOM_PRESETS_KEY);
    if (raw === cachedPresetsRaw) return cachedPresetsValue;
    cachedPresetsRaw = raw;
    cachedPresetsValue = parseCustomPresets(raw);
    return cachedPresetsValue;
  } catch {
    return EMPTY_CUSTOM_PRESETS;
  }
}

function getCustomPresetsServerSnapshot(): number[] {
  return EMPTY_CUSTOM_PRESETS;
}

function subscribeCustomPresets(callback: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = () => callback();
  window.addEventListener('storage', handler);
  window.addEventListener(CUSTOM_PRESETS_EVENT, handler);
  return () => {
    window.removeEventListener('storage', handler);
    window.removeEventListener(CUSTOM_PRESETS_EVENT, handler);
  };
}

function guardarCustomPresetsStorage(presets: number[]) {
  if (typeof window === 'undefined') return;
  try {
    const raw = JSON.stringify(presets);
    window.localStorage.setItem(CUSTOM_PRESETS_KEY, raw);
    cachedPresetsRaw = raw;
    cachedPresetsValue = presets.length > 0 ? presets : EMPTY_CUSTOM_PRESETS;
    window.dispatchEvent(new Event(CUSTOM_PRESETS_EVENT));
  } catch {
    // Ignorar errores de cuota o modo privado
  }
}

function formatearMedida(valor: number): string {
  return Number.isInteger(valor) ? valor.toFixed(0) : valor.toFixed(1);
}

function formatearFechaCorta(date: Date): string {
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const yy = String(date.getFullYear()).slice(-2);
  return `${dd}/${mm}/${yy}`;
}

export function CalculadoraClient({
  formulas,
  materiasPrimas,
  idInicial,
}: CalculadoraClientProps) {
  const router = useRouter();
  const { refreshData } = usePerfumArtData();

  const mapaMP = useMemo(() => {
    const map = new Map<number, MateriaPrima>();
    for (const mp of materiasPrimas) map.set(mp.id, mp);
    return map;
  }, [materiasPrimas]);

  // Solo materias primas tipo Solvente del inventario (sin agua desmineralizada)
  const solventes = useMemo(() => {
    return materiasPrimas.filter((mp) => {
      const t = normalizarTexto(mp.tipo_materia_prima);
      return t.includes('solvente') || t.includes('alcohol');
    });
  }, [materiasPrimas]);

  const formulaInicial = useMemo(() => {
    if (idInicial === null) return null;
    return formulas.find((f) => f.id === idInicial) ?? null;
  }, [formulas, idInicial]);

  const [idFormulaSel, setIdFormulaSel] = useState<string>(
    formulaInicial ? String(formulaInicial.id) : ''
  );
  const [busquedaFormula, setBusquedaFormula] = useState<string>('');
  const [pctEsencia, setPctEsencia] = useState<number>(() => {
    if (formulaInicial && formulaInicial.tipo === 'PERFUME') {
      const c = Math.round(Number(formulaInicial.concentracion_final) || 20);
      return Math.min(40, Math.max(1, c));
    }
    return 20;
  });
  const [volumenUnidad, setVolumenUnidad] = useState<number>(100);
  const [modoPersonalizado, setModoPersonalizado] = useState<boolean>(false);
  const [volumenCustomStr, setVolumenCustomStr] = useState<string>('');
  const [unidadesStr, setUnidadesStr] = useState<string>('1');
  const [idSolventeSel, setIdSolventeSel] = useState<string>(
    solventes[0] ? String(solventes[0].id) : ''
  );

  const customPresets = useSyncExternalStore(
    subscribeCustomPresets,
    getCustomPresetsSnapshot,
    getCustomPresetsServerSnapshot
  );

  // Modales y estado de guardado
  const [modalStockAbierto, setModalStockAbierto] = useState(false);
  const [modalConfirmarAbierto, setModalConfirmarAbierto] = useState(false);
  const [codigoLoteActual, setCodigoLoteActual] = useState('');
  const [estadoInicialLote, setEstadoInicialLote] =
    useState<EstadoInicialLote>('MACERACION');
  const [acordeIncorporadoExito, setAcordeIncorporadoExito] = useState(false);
  const [guardandoLote, setGuardandoLote] = useState(false);
  const [loteCreadoExito, setLoteCreadoExito] = useState(false);
  const [errorProduccion, setErrorProduccion] = useState<string | null>(null);

  const formulaActiva = useMemo(() => {
    if (!idFormulaSel) return null;
    const idNum = Number(idFormulaSel);
    return formulas.find((f) => f.id === idNum) ?? null;
  }, [formulas, idFormulaSel]);

  const formulasFiltradas = useMemo(() => {
    if (!busquedaFormula.trim()) return formulas;
    return formulas.filter((f) => coincideFormulaConBusqueda(busquedaFormula, f, mapaMP));
  }, [formulas, busquedaFormula, mapaMP]);

  const opcionesSelectFormulas = useMemo(() => {
    if (!busquedaFormula.trim()) return formulas;
    if (
      formulaActiva &&
      !formulasFiltradas.some((f) => f.id === formulaActiva.id)
    ) {
      return [formulaActiva, ...formulasFiltradas];
    }
    return formulasFiltradas;
  }, [formulas, formulasFiltradas, busquedaFormula, formulaActiva]);

  const solventeActivo = useMemo(() => {
    if (solventes.length === 0) return null;
    if (idSolventeSel) {
      const found = solventes.find((s) => String(s.id) === idSolventeSel);
      if (found) return found;
    }
    return solventes[0];
  }, [solventes, idSolventeSel]);

  const handleSeleccionarFormula = (valor: string) => {
    setIdFormulaSel(valor);
    setErrorProduccion(null);
    if (!valor) return;
    const found = formulas.find((f) => String(f.id) === valor);
    if (found && found.tipo === 'PERFUME') {
      const c = Math.round(Number(found.concentracion_final) || 20);
      setPctEsencia(Math.min(40, Math.max(1, c)));
    }
  };

  const esAcorde = formulaActiva?.tipo === 'ACORDE';
  const unidadesParsed = Number.parseInt(unidadesStr, 10);
  const unidades = Number.isFinite(unidadesParsed) && unidadesParsed > 0 ? unidadesParsed : 1;

  // Validación del volumen personalizado en tiempo real
  const volumenCustomParsed = Number.parseFloat(volumenCustomStr.replace(',', '.'));
  const volumenCustomValido =
    Number.isFinite(volumenCustomParsed) &&
    volumenCustomParsed >= MIN_VOLUMEN_CUSTOM &&
    volumenCustomParsed <= MAX_VOLUMEN_CUSTOM;
  const volumenCustomInvalido =
    modoPersonalizado && volumenCustomStr.trim() !== '' && !volumenCustomValido;

  const volumenCustomNormalizado = volumenCustomValido
    ? Number(volumenCustomParsed.toFixed(1))
    : null;

  const puedeGuardarPresetCustom =
    modoPersonalizado &&
    volumenCustomNormalizado !== null &&
    customPresets.length < MAX_CUSTOM_PRESETS &&
    !(VOLUMENES_PRESET as readonly number[]).includes(volumenCustomNormalizado) &&
    !customPresets.includes(volumenCustomNormalizado);

  const handleSeleccionarPresetVolumen = (vol: number) => {
    setModoPersonalizado(false);
    setVolumenUnidad(vol);
  };

  const handleActivarPersonalizado = () => {
    setModoPersonalizado(true);
    if (volumenCustomStr.trim() === '') {
      setVolumenCustomStr(String(volumenUnidad));
    } else if (volumenCustomValido) {
      setVolumenUnidad(Number(volumenCustomParsed.toFixed(1)));
    }
  };

  const handleCambioVolumenCustom = (raw: string) => {
    setVolumenCustomStr(raw);
    const parsed = Number.parseFloat(raw.replace(',', '.'));
    if (
      Number.isFinite(parsed) &&
      parsed >= MIN_VOLUMEN_CUSTOM &&
      parsed <= MAX_VOLUMEN_CUSTOM
    ) {
      setVolumenUnidad(Number(parsed.toFixed(1)));
    }
  };

  const handleGuardarPresetCustom = () => {
    if (!puedeGuardarPresetCustom || volumenCustomNormalizado === null) return;
    const siguientes = [...customPresets, volumenCustomNormalizado].sort((a, b) => a - b);
    guardarCustomPresetsStorage(siguientes);
    setModoPersonalizado(false);
    setVolumenUnidad(volumenCustomNormalizado);
  };

  const handleQuitarPresetCustom = (vol: number) => {
    const siguientes = customPresets.filter((item) => item !== vol);
    guardarCustomPresetsStorage(siguientes);
  };

  // Cálculos físicos exactos
  const volumenTotalLote = volumenUnidad * unidades;
  const mlEsencia = esAcorde ? 0 : volumenTotalLote * (pctEsencia / 100);
  const mlSolvente = esAcorde ? 0 : volumenTotalLote * ((100 - pctEsencia) / 100);
  const conAlcohol = esSolventeAlcoholico(solventeActivo?.nombre);
  const densidadSolvente = conAlcohol ? DENSIDAD_ALCOHOL : DENSIDAD_SOLVENTE_SIN_ALCOHOL;

  const gramosEsencia = esAcorde ? volumenTotalLote : mlEsencia * DENSIDAD_ESENCIA;
  const gramosSolvente = esAcorde ? 0 : mlSolvente * densidadSolvente;
  const graduacionFinal = conAlcohol ? ((100 - pctEsencia) / 100) * 96 : 0;
  const catConcentracion = obtenerCategoriaConcentracion(pctEsencia);

  // Fecha sugerida de embotellado / disponibilidad
  const fechaEstimada = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() + (esAcorde ? 14 : 35));
    return formatearFechaCorta(d);
  }, [esAcorde]);

  // Desglose por estrato
  const desgloseEstratos = useMemo(() => {
    if (!formulaActiva) return { salida: [], corazon: [], fondo: [] };
    const mapItem = (d: FormulaDetalle) => {
      const mp = mapaMP.get(d.id_materia_prima);
      const gramosReq = (Number(d.porcentaje_total) / 100) * gramosEsencia;
      return {
        id: d.id,
        id_materia_prima: d.id_materia_prima,
        nombre: mp?.nombre ?? `Insumo #${d.id_materia_prima}`,
        pureza: mp && Number(mp.pureza_concentracion) > 0 ? Number(mp.pureza_concentracion) : 100,
        porcentaje_total: Number(d.porcentaje_total),
        gramos: gramosReq,
      };
    };

    return {
      salida: formulaActiva.detalles.filter((d) => d.estrato === 'SALIDA').map(mapItem),
      corazon: formulaActiva.detalles.filter((d) => d.estrato === 'CORAZON').map(mapItem),
      fondo: formulaActiva.detalles.filter((d) => d.estrato === 'FONDO').map(mapItem),
    };
  }, [formulaActiva, mapaMP, gramosEsencia]);

  // Agrupación deduplicada de insumos para verificación de stock y descuento RPC
  const { itemsVerificacion, insumosADescontar } = useMemo(() => {
    const mapaReq = new Map<number, number>();
    if (formulaActiva) {
      for (const d of formulaActiva.detalles) {
        const req = (Number(d.porcentaje_total) / 100) * gramosEsencia;
        mapaReq.set(d.id_materia_prima, (mapaReq.get(d.id_materia_prima) ?? 0) + req);
      }
    }

    const items: ItemVerificacionStock[] = [];
    const descuento: InsumoADescontarPayload[] = [];

    for (const [idMp, req] of mapaReq.entries()) {
      const mp = mapaMP.get(idMp);
      items.push({
        key: `mp-${idMp}`,
        nombre: mp?.nombre ?? `Insumo #${idMp}`,
        requerido: req,
        disponible: mp ? Number(mp.stock_actual) : 0,
      });
      descuento.push({
        id_materia_prima: idMp,
        cantidad_requerida: req,
        unidad_medida: 'g',
      });
    }

    if (formulaActiva && !esAcorde) {
      if (solventeActivo) {
        items.push({
          key: `solv-${solventeActivo.id}`,
          nombre: `${solventeActivo.nombre} (Solvente)`,
          requerido: gramosSolvente,
          disponible: Number(solventeActivo.stock_actual),
        });
        descuento.push({
          id_materia_prima: solventeActivo.id,
          cantidad_requerida: gramosSolvente,
          unidad_medida: 'g',
        });
      } else {
        items.push({
          key: 'sin-solvente',
          nombre: 'Sin solvente cargado en inventario',
          requerido: gramosSolvente,
          disponible: 0,
        });
      }
    }

    return { itemsVerificacion: items, insumosADescontar: descuento };
  }, [formulaActiva, esAcorde, gramosEsencia, gramosSolvente, mapaMP, solventeActivo]);

  const abrirModalConfirmacion = () => {
    if (!formulaActiva) return;
    if (modoPersonalizado && !volumenCustomValido) {
      setErrorProduccion(
        `Ingresá una capacidad válida entre ${MIN_VOLUMEN_CUSTOM} y ${MAX_VOLUMEN_CUSTOM.toLocaleString('es-AR')} ${esAcorde ? 'g' : 'ml'}.`
      );
      return;
    }
    if (!esAcorde && !solventeActivo) {
      setErrorProduccion(
        'Debés cargar al menos un solvente en Inventario antes de producir un lote de perfume.'
      );
      return;
    }
    const sufijo = String(Date.now()).slice(-6);
    setCodigoLoteActual(`${esAcorde ? 'ACORDE-' : 'LOTE-'}${sufijo}`);
    setEstadoInicialLote('MACERACION');
    setAcordeIncorporadoExito(false);
    setErrorProduccion(null);
    setLoteCreadoExito(false);
    setModalStockAbierto(false);
    setModalConfirmarAbierto(true);
  };

  const cerrarModalConfirmacion = () => {
    setModalConfirmarAbierto(false);
    setLoteCreadoExito(false);
    setAcordeIncorporadoExito(false);
    setEstadoInicialLote('MACERACION');
    setErrorProduccion(null);
  };

  const handleConfirmarProduccion = async () => {
    if (!formulaActiva) return;
    setGuardandoLote(true);
    setErrorProduccion(null);

    const res = await producirLote({
      id_formula: formulaActiva.id,
      codigo_lote: codigoLoteActual,
      unidades,
      volumen_total: volumenTotalLote,
      concentracion_pct: esAcorde ? 100 : pctEsencia,
      id_solvente: esAcorde ? null : (solventeActivo?.id ?? null),
      es_acorde: esAcorde,
      estado_inicial: estadoInicialLote,
      insumos: insumosADescontar,
    });

    setGuardandoLote(false);

    if (!res.ok) {
      setErrorProduccion(res.error ?? 'Error al registrar el lote de producción.');
      return;
    }

    setAcordeIncorporadoExito(Boolean(res.acordeIncorporado));
    setLoteCreadoExito(true);
    void refreshData();
  };

  const renderBloqueEstrato = ({
    id,
    titulo,
    subtitulo,
    pctTeorico,
    items,
    icon: Icon,
    accentBg,
    accentText,
    barColor,
    dotColor,
  }: {
    id: string;
    titulo: string;
    subtitulo: string;
    pctTeorico: number;
    items: typeof desgloseEstratos.salida;
    icon: typeof Sun;
    accentBg: string;
    accentText: string;
    barColor: string;
    dotColor: string;
  }) => {
    if (items.length === 0) return null;
    const totalGramos = items.reduce((s, it) => s + it.gramos, 0);
    return (
      <div
        key={id}
        className="rounded-2xl border border-pa-border bg-pa-surface-2/60 p-4 sm:p-5"
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <div
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${accentBg} ${accentText}`}
            >
              <Icon className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-pa-text">{titulo}</h3>
              <p className="truncate text-xs text-pa-text-2">{subtitulo}</p>
            </div>
          </div>
          <span className="shrink-0 rounded-full bg-pa-gold-container px-3 py-1 text-xs font-bold tabular-nums text-pa-gold-light">
            {pctTeorico.toFixed(0)}% · {totalGramos.toFixed(2)} g
          </span>
        </div>

        {/* Barra de progreso horizontal del estrato */}
        <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-pa-surface">
          <div
            className={`h-full rounded-full transition-all duration-300 ${barColor}`}
            style={{ width: `${Math.min(100, Math.max(0, pctTeorico))}%` }}
          />
        </div>

        {/* Lista de ingredientes del estrato */}
        <ul className="mt-3.5 divide-y divide-pa-border/60">
          {items.map((it) => (
            <li
              key={it.id}
              className="flex items-center justify-between gap-3 py-2.5 text-xs first:pt-0 last:pb-0"
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${dotColor}`} />
                <div className="min-w-0">
                  <p className="truncate font-medium text-pa-text">
                    {capitalizarNombre(it.nombre)}
                  </p>
                  <p className="text-[11px] text-pa-hint">
                    Pureza {it.pureza.toFixed(0)}%
                  </p>
                </div>
              </div>
              <span className="flex shrink-0 items-center gap-3 tabular-nums">
                <strong className="text-sm font-bold text-pa-gold-light">
                  {it.gramos.toFixed(2)} g
                </strong>
                <span className="w-11 text-right text-pa-hint">
                  {it.porcentaje_total.toFixed(1)}%
                </span>
              </span>
            </li>
          ))}
        </ul>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Cabecera */}
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="pa-overline">
            {!formulaActiva
              ? 'SELECCIÓN REQUERIDA'
              : esAcorde
                ? 'ACORDE CONCENTRADO (SIN ALCOHOL)'
                : 'FÓRMULA BASE ACTIVA'}
          </p>
          <h1 className="mt-1 font-serif text-3xl font-bold text-pa-text">
            {!formulaActiva
              ? 'Calculadora de Laboratorio'
              : esAcorde
                ? 'Preparación de Acorde'
                : 'Calculadora de Dilución'}
          </h1>
        </div>

        <Link
          href="/lotes"
          className="pa-btn-outline inline-flex items-center justify-center gap-2 self-start px-4 py-2.5 text-xs font-bold sm:self-auto"
        >
          <Layers className="h-4 w-4 text-pa-gold" />
          Ver Lotes
        </Link>
      </header>

      {/* Selector de fórmula o acorde */}
      <section className="pa-card space-y-3 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label
            htmlFor="selector-formula-calc"
            className="block text-xs font-semibold uppercase tracking-wider text-pa-gold-muted"
          >
            Fórmula o Acorde a preparar
          </label>
          {busquedaFormula.trim() && (
            <span className="text-[11px] font-semibold text-pa-gold-light">
              {formulasFiltradas.length}{' '}
              {formulasFiltradas.length === 1 ? 'coincidencia' : 'coincidencias'}
            </span>
          )}
        </div>

        {formulas.length > 0 && (
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-pa-gold-muted" />
            <input
              type="search"
              value={busquedaFormula}
              onChange={(e) => setBusquedaFormula(e.target.value)}
              placeholder="Filtrar por nombre, notas, #tags o ingredientes (ej: mar, vainilla)..."
              aria-label="Filtrar fórmulas en la calculadora"
              className="pa-input w-full py-2.5 pl-10 pr-9 text-xs sm:text-sm"
            />
            {busquedaFormula && (
              <button
                type="button"
                onClick={() => setBusquedaFormula('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1 text-pa-text-2 hover:text-pa-text"
                aria-label="Limpiar filtro de fórmulas"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        )}

        <select
          id="selector-formula-calc"
          value={idFormulaSel}
          onChange={(e) => handleSeleccionarFormula(e.target.value)}
          className="pa-input w-full px-4 py-3.5 text-base font-bold"
        >
          <option value="">Seleccionar fórmula o acorde...</option>
          {opcionesSelectFormulas.map((f) => {
            const tag = f.tipo === 'ACORDE' ? 'AC' : 'PF';
            const info =
              f.tipo === 'ACORDE'
                ? 'Acorde puro (100%)'
                : `${(Number(f.concentracion_final) || 20).toFixed(0)}% conc.`;
            return (
              <option key={f.id} value={f.id}>
                [{tag}] {f.nombre} · {info}
              </option>
            );
          })}
        </select>

        {busquedaFormula.trim() && formulasFiltradas.length === 0 && (
          <p className="text-xs text-pa-text-2">
            Ninguna fórmula coincide con «{busquedaFormula.trim()}».
          </p>
        )}

        {!formulaActiva && !busquedaFormula.trim() && (
          <p className="text-xs text-pa-text-2">
            {formulas.length === 0
              ? 'Aún no tenés fórmulas creadas. Creá una en Formulación para calcular sus cantidades.'
              : 'Seleccioná una fórmula o acorde arriba para calcular sus cantidades exactas en balanza.'}
          </p>
        )}
      </section>

      {/* Bloques de cálculo (ocultos hasta elegir fórmula) */}
      {formulaActiva && (
        <div className="space-y-6">
          {/* Concentración + Solvente (solo en Modo Perfume) */}
          {!esAcorde && (
            <section className="pa-card space-y-5 p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="pa-overline">1. CONCENTRACIÓN Y VEHÍCULO</p>
                <span className="rounded-full border border-pa-gold-muted bg-pa-gold-container px-3 py-1 text-xs font-bold text-pa-gold-light">
                  {catConcentracion.codigo} · {pctEsencia.toFixed(1)}%
                </span>
              </div>

              {/* Presets EdC / EdT / EdP / Extrait */}
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                {CONCENTRACION_PRESETS.map((preset) => {
                  const activo = catConcentracion.codigo === preset.codigo;
                  return (
                    <button
                      key={preset.codigo}
                      type="button"
                      onClick={() => setPctEsencia(preset.pct)}
                      className={`rounded-2xl border p-3 text-left transition ${
                        activo
                          ? 'border-pa-gold bg-pa-gold-container text-pa-gold-light'
                          : 'border-pa-border bg-pa-surface-2 text-pa-text-2 hover:border-pa-outline'
                      }`}
                    >
                      <p className="text-sm font-bold">{preset.codigo}</p>
                      <p className="mt-0.5 text-[11px] opacity-85">{preset.rango}</p>
                    </button>
                  );
                })}
              </div>

              {/* Slider sincronizado */}
              <div>
                <div className="mb-1.5 flex items-center justify-between text-xs">
                  <span className="font-semibold text-pa-text-2">
                    Ajuste fino de esencia
                  </span>
                  <span className="font-bold text-pa-gold-light">{pctEsencia}%</span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={40}
                  step={1}
                  value={pctEsencia}
                  onChange={(e) => setPctEsencia(Number(e.target.value))}
                  className="h-2 w-full cursor-pointer accent-pa-gold"
                  aria-label="Porcentaje de concentración de esencia"
                />
              </div>

              {/* Selector de solvente (solo tipo Solvente del inventario) */}
              <div>
                <label
                  htmlFor="selector-solvente-calc"
                  className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-pa-text-2"
                >
                  Solvente / Vehículo del inventario
                </label>
                {solventes.length === 0 ? (
                  <p className="rounded-xl border border-pa-danger-stroke bg-pa-danger-bg px-3.5 py-2.5 text-xs text-pa-danger-text">
                    No tenés solventes cargados en tu inventario. Agregá Alcohol de Cereal 96°
                    o DPG en el Boticario.
                  </p>
                ) : (
                  <select
                    id="selector-solvente-calc"
                    value={solventeActivo?.id ?? ''}
                    onChange={(e) => setIdSolventeSel(e.target.value)}
                    className="pa-input w-full px-4 py-3 text-sm font-semibold"
                  >
                    {solventes.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.nombre} · {Number(s.stock_actual).toFixed(1)} g disponibles
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </section>
          )}

          {/* Volumen / Masa y Unidades */}
          <section className="pa-card space-y-4 p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="pa-overline">
                {esAcorde ? '1. MASA Y UNIDADES DEL ACORDE' : '2. VOLUMEN Y UNIDADES DEL LOTE'}
              </p>
              <span className="rounded-full bg-pa-gold-container px-3 py-1 text-xs font-bold text-pa-gold-light">
                {esAcorde
                  ? `${formatearMedida(volumenTotalLote)} g · 100% Puro`
                  : `${formatearMedida(volumenTotalLote)} ml (${unidades} u.)`}
              </span>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-12">
              <div className="sm:col-span-7">
                <span className="mb-2 block text-xs font-semibold uppercase tracking-wider text-pa-text-2">
                  {esAcorde ? 'Masa por frasco (gramos)' : 'Capacidad por frasco (ml)'}
                </span>
                <div className="flex flex-wrap gap-2">
                  {VOLUMENES_PRESET.map((vol) => {
                    const activo = !modoPersonalizado && volumenUnidad === vol;
                    return (
                      <button
                        key={vol}
                        type="button"
                        onClick={() => handleSeleccionarPresetVolumen(vol)}
                        className={`rounded-xl border px-3.5 py-2.5 text-xs font-bold transition ${
                          activo
                            ? 'border-pa-gold bg-pa-gold-container text-pa-gold-light'
                            : 'border-pa-border bg-pa-surface-2 text-pa-text-2 hover:text-pa-text'
                        }`}
                      >
                        {vol} {esAcorde ? 'g' : 'ml'}
                      </button>
                    );
                  })}

                  {customPresets.map((vol) => {
                    const activo = !modoPersonalizado && volumenUnidad === vol;
                    return (
                      <div
                        key={`custom-${vol}`}
                        className={`inline-flex items-center rounded-xl border text-xs font-bold transition ${
                          activo
                            ? 'border-pa-gold bg-pa-gold-container text-pa-gold-light'
                            : 'border-pa-border bg-pa-surface-2 text-pa-text-2 hover:text-pa-text'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => handleSeleccionarPresetVolumen(vol)}
                          className="py-2.5 pl-3 pr-1.5"
                        >
                          {formatearMedida(vol)} {esAcorde ? 'g' : 'ml'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleQuitarPresetCustom(vol)}
                          className="mr-1.5 flex h-5 w-5 items-center justify-center rounded-md opacity-70 transition hover:bg-pa-surface hover:opacity-100"
                          aria-label={`Quitar medida favorita ${formatearMedida(vol)} ${esAcorde ? 'g' : 'ml'}`}
                          title="Quitar favorito"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    );
                  })}

                  <button
                    type="button"
                    onClick={handleActivarPersonalizado}
                    className={`rounded-xl border px-3.5 py-2.5 text-xs font-bold transition ${
                      modoPersonalizado
                        ? 'border-pa-gold bg-pa-gold-container text-pa-gold-light'
                        : 'border-pa-border bg-pa-surface-2 text-pa-text-2 hover:text-pa-text'
                    }`}
                  >
                    Personalizado
                  </button>
                </div>

                {modoPersonalizado && (
                  <div className="mt-3 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="relative w-40">
                        <input
                          id="volumen-custom-lote"
                          type="number"
                          inputMode="decimal"
                          min={MIN_VOLUMEN_CUSTOM}
                          max={MAX_VOLUMEN_CUSTOM}
                          step="any"
                          value={volumenCustomStr}
                          onChange={(e) => handleCambioVolumenCustom(e.target.value)}
                          placeholder="Ej: 60"
                          aria-label={
                            esAcorde
                              ? 'Masa personalizada en gramos'
                              : 'Capacidad personalizada en mililitros'
                          }
                          className="pa-input w-full py-2 pl-3.5 pr-10 text-sm font-bold tabular-nums"
                        />
                        <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-pa-gold-muted">
                          {esAcorde ? 'g' : 'ml'}
                        </span>
                      </div>

                      {puedeGuardarPresetCustom && volumenCustomNormalizado !== null && (
                        <button
                          type="button"
                          onClick={handleGuardarPresetCustom}
                          className="inline-flex items-center gap-1 rounded-xl border border-pa-gold-muted/60 bg-pa-gold-container/50 px-3 py-2 text-xs font-semibold text-pa-gold-light transition hover:border-pa-gold hover:bg-pa-gold-container"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          Guardar {formatearMedida(volumenCustomNormalizado)}{' '}
                          {esAcorde ? 'g' : 'ml'}
                        </button>
                      )}
                    </div>

                    {volumenCustomInvalido && (
                      <p className="text-[11px] font-medium text-pa-danger-text">
                        Ingresá un valor entre {MIN_VOLUMEN_CUSTOM} y{' '}
                        {MAX_VOLUMEN_CUSTOM.toLocaleString('es-AR')}{' '}
                        {esAcorde ? 'g' : 'ml'}.
                      </p>
                    )}
                  </div>
                )}
              </div>

              <div className="sm:col-span-5">
                <label
                  htmlFor="unidades-lote"
                  className="mb-2 block text-xs font-semibold uppercase tracking-wider text-pa-text-2"
                >
                  {esAcorde ? 'Frascos ámbar / Unidades' : 'Frascos / Unidades a elaborar'}
                </label>
                <input
                  id="unidades-lote"
                  type="number"
                  min={1}
                  max={999}
                  value={unidadesStr}
                  onChange={(e) => setUnidadesStr(e.target.value)}
                  className="pa-input w-full px-4 py-2.5 text-center text-base font-bold"
                />
              </div>
            </div>
          </section>

          {/* Tarjeta de Dilución Exacta (solo Perfumes) */}
          {!esAcorde && (
            <section className="pa-card space-y-4 p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Droplets className="h-4 w-4 text-pa-gold" />
                  <p className="pa-overline">FÓRMULA DE DILUCIÓN EXACTA</p>
                </div>
                <span className="rounded-full border border-pa-border bg-pa-surface-2 px-3 py-1 text-xs font-bold text-pa-gold-light">
                  {conAlcohol
                    ? `${graduacionFinal.toFixed(1)}° Vol.`
                    : '0° Vol. (Sin alcohol)'}
                </span>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {/* Esencia */}
                <div className="rounded-2xl border border-pa-border bg-pa-surface-2 p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-pa-text-2">
                      Concentrado / Esencia
                    </span>
                    <span className="text-sm font-bold text-pa-gold-light">
                      {mlEsencia.toFixed(1)} ml
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-pa-text-2">
                    Peso en balanza:{' '}
                    <strong className="text-pa-text">{gramosEsencia.toFixed(1)} g</strong>
                  </p>
                  <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-pa-surface">
                    <div
                      className="h-full rounded-full bg-pa-gold"
                      style={{ width: `${pctEsencia}%` }}
                    />
                  </div>
                </div>

                {/* Solvente */}
                <div className="rounded-2xl border border-pa-border bg-pa-surface-2 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-xs font-bold uppercase tracking-wider text-pa-text-2">
                      {solventeActivo?.nombre ?? 'Solvente'}
                    </span>
                    <span className="shrink-0 text-sm font-bold text-pa-text">
                      {mlSolvente.toFixed(1)} ml
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-pa-text-2">
                    Peso en balanza:{' '}
                    <strong className="text-pa-text">{gramosSolvente.toFixed(1)} g</strong>
                  </p>
                  <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-pa-surface">
                    <div
                      className="h-full rounded-full bg-pa-outline"
                      style={{ width: `${100 - pctEsencia}%` }}
                    />
                  </div>
                </div>
              </div>
            </section>
          )}

          {/* Desglose exacto de ingredientes en balanza */}
          <section className="pa-card space-y-4 p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="pa-overline">PESAJE POR ESTRATO</p>
                <h2 className="mt-0.5 font-serif text-xl font-bold text-pa-text">
                  {esAcorde ? 'Composición del Acorde' : 'Ingredientes de la Fórmula'}
                </h2>
              </div>
              <span className="rounded-full bg-pa-gold-container px-3 py-1 text-xs font-bold tabular-nums text-pa-gold-light">
                {gramosEsencia.toFixed(2)} g {esAcorde ? 'puros' : 'concentrado'}
              </span>
            </div>

            {formulaActiva.detalles.length === 0 ? (
              <p className="text-xs text-pa-hint">
                Esta fórmula aún no posee ingredientes cargados.
              </p>
            ) : (
              <div className="space-y-3.5">
                {renderBloqueEstrato({
                  id: 'SALIDA',
                  titulo: 'Notas de Salida',
                  subtitulo: 'Impresión inicial · Alta volatilidad',
                  pctTeorico: Number(formulaActiva.pct_notas_salida),
                  items: desgloseEstratos.salida,
                  icon: Sun,
                  accentText: 'text-[#FACC15]',
                  accentBg: 'bg-[#3A2F14]',
                  barColor: 'bg-[#EAB308]',
                  dotColor: 'bg-[#EAB308]',
                })}
                {renderBloqueEstrato({
                  id: 'CORAZON',
                  titulo: 'Notas de Corazón',
                  subtitulo: 'Cuerpo y carácter central',
                  pctTeorico: Number(formulaActiva.pct_notas_corazon),
                  items: desgloseEstratos.corazon,
                  icon: Heart,
                  accentText: 'text-[#F59E0B]',
                  accentBg: 'bg-[#3D2418]',
                  barColor: 'bg-[#F59E0B]',
                  dotColor: 'bg-[#F59E0B]',
                })}
                {renderBloqueEstrato({
                  id: 'FONDO',
                  titulo: 'Notas de Fondo',
                  subtitulo: 'Estela, fijación y persistencia',
                  pctTeorico: Number(formulaActiva.pct_notas_fondo),
                  items: desgloseEstratos.fondo,
                  icon: Anchor,
                  accentText: 'text-[#D99B66]',
                  accentBg: 'bg-[#33221C]',
                  barColor: 'bg-pa-gold',
                  dotColor: 'bg-pa-gold',
                })}
              </div>
            )}

            <button
              type="button"
              onClick={() => setModalStockAbierto(true)}
              className="pa-btn-outline flex w-full items-center justify-center gap-2 py-3 text-xs font-bold"
            >
              <ClipboardCheck className="h-4 w-4 text-pa-gold" />
              Verificar Stock en Inventario
            </button>
          </section>

          {/* Calendario de Maceración */}
          <section className="pa-card space-y-4 p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <CalendarClock className="h-5 w-5 text-pa-gold" />
                <div>
                  <h2 className="font-serif text-xl font-bold text-pa-text">
                    {esAcorde ? 'Maduración del Concentrado' : 'Calendario de Maceración'}
                  </h2>
                  <p className="text-xs text-pa-text-2">
                    {esAcorde
                      ? 'Guía de reposo para maduración de Acorde aromático'
                      : 'Guía de reposo para maduración aromática'}
                  </p>
                </div>
              </div>
              <span className="rounded-full border border-pa-gold-muted bg-pa-gold-container px-3 py-1 text-xs font-bold text-pa-gold-light">
                {esAcorde ? '14 Días Totales' : '35 Días Totales'}
              </span>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-2xl border border-pa-border bg-pa-surface-2 p-4">
                <div className="flex items-center justify-between text-xs font-bold">
                  <span className="text-pa-gold-light">
                    {esAcorde
                      ? '● Maduración en Concentrado Puro'
                      : '● Fase 1: Maceración en Frío'}
                  </span>
                  <span className="text-pa-text">{esAcorde ? '7 – 14 Días' : '14 Días'}</span>
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-pa-text-2">
                  {esAcorde
                    ? 'Reposo de 7 a 14 días en frasco ámbar fresco para integrar los aromas.'
                    : 'Reposo absoluto en vidrio ámbar a 12°C–15°C para enlace de ésteres.'}
                </p>
              </div>

              {!esAcorde && (
                <div className="rounded-2xl border border-pa-border bg-pa-surface-2 p-4">
                  <div className="flex items-center justify-between text-xs font-bold">
                    <span className="text-pa-gold-light">
                      ● Fase 2: Filtrado y Maduración
                    </span>
                    <span className="text-pa-text">21 Días</span>
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-pa-text-2">
                    Filtrado en frío y estabilización final antes del envasado definitivo.
                  </p>
                </div>
              )}
            </div>

            <div className="flex items-center justify-between rounded-2xl border border-pa-gold-muted/40 bg-pa-gold-container/40 px-4 py-3">
              <span className="text-xs font-bold uppercase tracking-wider text-pa-text-2">
                {esAcorde
                  ? 'Disponible para usar en fórmulas'
                  : 'Fecha sugerida de embotellado'}
              </span>
              <span className="inline-flex items-center gap-1.5 text-sm font-bold text-pa-gold-light">
                <CheckCircle2 className="h-4 w-4 text-pa-gold" />
                {fechaEstimada}
              </span>
            </div>
          </section>

          {errorProduccion && !modalConfirmarAbierto && (
            <div className="rounded-2xl border border-pa-danger-stroke bg-pa-danger-bg px-4 py-3 text-xs font-medium text-pa-danger-text">
              {errorProduccion}
            </div>
          )}

          {/* CTA Principal (sin botón de Imprimir Ficha) */}
          <div className="pt-1">
            <button
              type="button"
              onClick={abrirModalConfirmacion}
              className="pa-btn-primary flex w-full items-center justify-center gap-2 py-4 text-sm sm:mx-auto sm:max-w-md"
            >
              <Save className="h-5 w-5" />
              {esAcorde ? 'Guardar Lote de Acorde' : 'Guardar Lote de Dilución'}
            </button>
          </div>
        </div>
      )}

      {/* Modales */}
      <VerificacionStockModal
        abierto={modalStockAbierto}
        esAcorde={esAcorde}
        volumenTotal={volumenTotalLote}
        items={itemsVerificacion}
        onClose={() => setModalStockAbierto(false)}
        onProcederMezcla={abrirModalConfirmacion}
      />

      <ConfirmarLoteModal
        abierto={modalConfirmarAbierto}
        codigoLote={codigoLoteActual}
        nombreFormula={formulaActiva?.nombre ?? ''}
        esAcorde={esAcorde}
        unidades={unidades}
        volumenUnidad={volumenUnidad}
        categoriaCodigo={catConcentracion.codigo}
        gramosEsencia={gramosEsencia}
        nombreSolvente={
          esAcorde
            ? 'Sin dilución alcohólica (Concentrado 100%)'
            : `Solvente (${solventeActivo?.nombre ?? 'Sin asignar'})`
        }
        gramosSolvente={gramosSolvente}
        mlSolvente={mlSolvente}
        volumenTotal={volumenTotalLote}
        estadoInicial={estadoInicialLote}
        onEstadoInicialChange={setEstadoInicialLote}
        acordeIncorporado={acordeIncorporadoExito}
        guardando={guardandoLote}
        creadoExitosamente={loteCreadoExito}
        error={errorProduccion}
        onClose={cerrarModalConfirmacion}
        onConfirm={handleConfirmarProduccion}
        onVerLotes={() => {
          cerrarModalConfirmacion();
          router.push('/lotes');
        }}
      />
    </div>
  );
}
