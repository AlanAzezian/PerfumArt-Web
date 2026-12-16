'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ChevronDown,
  ChevronUp,
  FlaskConical,
  Layers,
  Pencil,
  Plus,
  Radar,
  Save,
  Scale,
  Trash2,
  X,
} from 'lucide-react';
import type {
  EstratoPiramide,
  FamiliaOlfativa,
  Formula,
  FormulaDetalle,
  MateriaPrima,
  TipoFormulacion,
} from '@/types/database';
import { CONCENTRACION_PRESETS, capitalizarNombre } from '@/types/database';
import {
  actualizarFormula,
  crearFormula,
} from '@/app/(app)/formulacion/actions';
import { usePerfumArtData } from '@/components/providers/PerfumArtDataProvider';
import { TagInput } from '@/components/ui/TagInput';

export interface FormulaConDetalles extends Formula {
  detalles: FormulaDetalle[];
}

interface IngredienteTemporal {
  id_materia_prima: number;
  nombre: string;
  estrato: EstratoPiramide;
  gramos: number;
  pureza: number;
}

interface FormulacionClientProps {
  familias: FamiliaOlfativa[];
  materiasPrimas: MateriaPrima[];
  formulasGuardadas: FormulaConDetalles[];
  tipoInicial: TipoFormulacion;
  formulaEditarInicial: FormulaConDetalles | null;
}

const PRIORIDAD_ESTRATO: Record<EstratoPiramide, number> = {
  SALIDA: 1,
  CORAZON: 2,
  FONDO: 3,
};

const ESTRATO_STYLES: Record<
  EstratoPiramide,
  { label: string; pillClass: string }
> = {
  SALIDA: {
    label: 'SALIDA',
    pillClass: 'bg-[#3A2F14] text-[#FACC15] border-[#665222]',
  },
  CORAZON: {
    label: 'CORAZÓN',
    pillClass: 'bg-[#3D2418] text-[#F59E0B] border-[#6E4029]',
  },
  FONDO: {
    label: 'FONDO',
    pillClass: 'bg-[#33221C] text-[#D99B66] border-[#5E3E33]',
  },
};

export function FormulacionClient({
  familias,
  materiasPrimas,
  formulasGuardadas,
  tipoInicial,
  formulaEditarInicial,
}: FormulacionClientProps) {
  const { refreshData } = usePerfumArtData();

  const mapaMP = useMemo(() => {
    const map = new Map<number, MateriaPrima>();
    for (const mp of materiasPrimas) map.set(mp.id, mp);
    return map;
  }, [materiasPrimas]);

  // Estado principal del editor
  const [idEditando, setIdEditando] = useState<number | null>(
    formulaEditarInicial?.id ?? null
  );
  const [tipoFormulacion, setTipoFormulacion] = useState<TipoFormulacion>(
    formulaEditarInicial?.tipo ?? tipoInicial
  );
  const [nombre, setNombre] = useState(formulaEditarInicial?.nombre ?? '');
  const [idFamilia, setIdFamilia] = useState<number>(
    formulaEditarInicial?.id_familia ?? familias[0]?.id ?? 1
  );
  const [concentracionObjetivo, setConcentracionObjetivo] = useState<number>(
    formulaEditarInicial && formulaEditarInicial.tipo === 'PERFUME'
      ? Number(formulaEditarInicial.concentracion_final) || 20
      : 20
  );
  const [notas, setNotas] = useState<string>(formulaEditarInicial?.notas ?? '');
  const [tags, setTags] = useState<string[]>(formulaEditarInicial?.tags ?? []);

  // Pirámide teórica (%)
  const [pctSalidaStr, setPctSalidaStr] = useState(
    formulaEditarInicial ? String(Number(formulaEditarInicial.pct_notas_salida)) : '15'
  );
  const [pctCorazonStr, setPctCorazonStr] = useState(
    formulaEditarInicial ? String(Number(formulaEditarInicial.pct_notas_corazon)) : '20'
  );
  const [pctFondoStr, setPctFondoStr] = useState(
    formulaEditarInicial ? String(Number(formulaEditarInicial.pct_notas_fondo)) : '65'
  );

  // Ingredientes temporales
  const [ingredientes, setIngredientes] = useState<IngredienteTemporal[]>(() => {
    if (!formulaEditarInicial) return [];
    return formulaEditarInicial.detalles.map((d) => {
      const mp = mapaMP.get(d.id_materia_prima);
      return {
        id_materia_prima: d.id_materia_prima,
        nombre: mp?.nombre ?? `Insumo #${d.id_materia_prima}`,
        estrato: d.estrato,
        gramos: Number(d.gramos),
        pureza: mp && Number(mp.pureza_concentracion) > 0 ? Number(mp.pureza_concentracion) : 100,
      };
    });
  });

  // Selector de ingrediente a agregar
  const [estratoActivo, setEstratoActivo] = useState<EstratoPiramide>('SALIDA');
  const [idMpSeleccionada, setIdMpSeleccionada] = useState<number | ''>('');
  const [gramosInput, setGramosInput] = useState('');

  // Paneles colapsables
  const [bibliotecaAbierta, setBibliotecaAbierta] = useState(false);
  const [previewAcordeAbierto, setPreviewAcordeAbierto] = useState(false);

  // Feedback
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const esAcorde = tipoFormulacion === 'ACORDE';

  // Materias primas disponibles para formular (excluye solventes; en modo acorde excluye acordes)
  const materiasDisponibles = useMemo(() => {
    return materiasPrimas.filter((mp) => {
      const tipo = (mp.tipo_materia_prima || '').toLowerCase();
      if (tipo === 'solvente' || tipo === 'envase') return false;
      if (esAcorde && tipo === 'acorde') return false;
      return true;
    });
  }, [materiasPrimas, esAcorde]);

  // Materia prima actualmente seleccionada en el dropdown
  const mpSeleccionada = useMemo(() => {
    if (materiasDisponibles.length === 0) return null;
    if (idMpSeleccionada !== '') {
      const found = materiasDisponibles.find((m) => m.id === idMpSeleccionada);
      if (found) return found;
    }
    return materiasDisponibles[0];
  }, [materiasDisponibles, idMpSeleccionada]);

  // Si la MP seleccionada es un Acorde, buscar su fórmula interna para vista previa
  const composicionAcordeSeleccionado = useMemo(() => {
    if (
      !mpSeleccionada ||
      (mpSeleccionada.tipo_materia_prima || '').toLowerCase() !== 'acorde'
    ) {
      return null;
    }
    const nombreNorm = mpSeleccionada.nombre.trim().toLowerCase();
    const formulaAcorde = formulasGuardadas.find(
      (f) => f.tipo === 'ACORDE' && f.nombre.trim().toLowerCase() === nombreNorm
    );
    if (!formulaAcorde || formulaAcorde.detalles.length === 0) return null;
    return formulaAcorde;
  }, [mpSeleccionada, formulasGuardadas]);

  // Biblioteca filtrada según tipo activo
  const bibliotecaFiltrada = useMemo(
    () => formulasGuardadas.filter((f) => f.tipo === tipoFormulacion),
    [formulasGuardadas, tipoFormulacion]
  );

  // Cálculos de pirámide
  const pctSalida = Number.parseFloat(pctSalidaStr) || 0;
  const pctCorazon = Number.parseFloat(pctCorazonStr) || 0;
  const pctFondo = Number.parseFloat(pctFondoStr) || 0;
  const totalPiramide = pctSalida + pctCorazon + pctFondo;
  const piramideValida = Math.abs(totalPiramide - 100) < 0.01;

  // Ordenar ingredientes por estrato y calcular totales
  const ingredientesOrdenados = useMemo(() => {
    return [...ingredientes].sort(
      (a, b) => PRIORIDAD_ESTRATO[a.estrato] - PRIORIDAD_ESTRATO[b.estrato]
    );
  }, [ingredientes]);

  const gramosPorEstrato = useMemo(() => {
    const acc: Record<EstratoPiramide, number> = { SALIDA: 0, CORAZON: 0, FONDO: 0 };
    for (const item of ingredientes) {
      acc[item.estrato] += item.gramos;
    }
    return acc;
  }, [ingredientes]);

  const totalPesajeGramos = useMemo(
    () => ingredientes.reduce((sum, i) => sum + i.gramos, 0),
    [ingredientes]
  );

  const mostrarToast = (texto: string) => {
    setToast(texto);
    window.setTimeout(() => {
      setToast((prev) => (prev === texto ? null : prev));
    }, 3500);
  };

  const cambiarTipoFormulacion = (nuevoTipo: TipoFormulacion) => {
    if (nuevoTipo === tipoFormulacion) return;
    setTipoFormulacion(nuevoTipo);
    setIdEditando(null);
    setError(null);
    setPreviewAcordeAbierto(false);
    // Si cambia a Acorde, remover posibles acordes ya agregados en la lista temporal
    if (nuevoTipo === 'ACORDE') {
      setIngredientes((prev) =>
        prev.filter((item) => {
          const mp = mapaMP.get(item.id_materia_prima);
          return (mp?.tipo_materia_prima || '').toLowerCase() !== 'acorde';
        })
      );
    }
  };

  const cargarParaEdicion = (f: FormulaConDetalles) => {
    setIdEditando(f.id);
    setTipoFormulacion(f.tipo);
    setNombre(f.nombre);
    setIdFamilia(f.id_familia);
    setPctSalidaStr(String(Number(f.pct_notas_salida)));
    setPctCorazonStr(String(Number(f.pct_notas_corazon)));
    setPctFondoStr(String(Number(f.pct_notas_fondo)));
    if (f.tipo === 'PERFUME') {
      setConcentracionObjetivo(Number(f.concentracion_final) || 20);
    }
    setNotas(f.notas ?? '');
    setTags(Array.isArray(f.tags) ? f.tags : []);
    setIngredientes(
      f.detalles.map((d) => {
        const mp = mapaMP.get(d.id_materia_prima);
        return {
          id_materia_prima: d.id_materia_prima,
          nombre: mp?.nombre ?? `Insumo #${d.id_materia_prima}`,
          estrato: d.estrato,
          gramos: Number(d.gramos),
          pureza:
            mp && Number(mp.pureza_concentracion) > 0
              ? Number(mp.pureza_concentracion)
              : 100,
        };
      })
    );
    setBibliotecaAbierta(false);
    setError(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const resetearFormulario = () => {
    setIdEditando(null);
    setNombre('');
    setPctSalidaStr('15');
    setPctCorazonStr('20');
    setPctFondoStr('65');
    setConcentracionObjetivo(20);
    setNotas('');
    setTags([]);
    setIngredientes([]);
    setGramosInput('');
    setError(null);
  };

  const handleAgregarIngrediente = () => {
    setError(null);
    if (!mpSeleccionada) {
      setError('No hay materias primas disponibles para añadir.');
      return;
    }

    const gramos = Number.parseFloat(gramosInput);
    if (!Number.isFinite(gramos) || gramos <= 0) {
      setError('Ingresá una cantidad de gramos mayor a 0.');
      return;
    }

    const pureza =
      Number(mpSeleccionada.pureza_concentracion) > 0
        ? Number(mpSeleccionada.pureza_concentracion)
        : 100;

    setIngredientes((prev) => {
      const idx = prev.findIndex(
        (it) =>
          it.id_materia_prima === mpSeleccionada.id && it.estrato === estratoActivo
      );
      if (idx >= 0) {
        const copia = [...prev];
        copia[idx] = {
          ...copia[idx],
          gramos: Number((copia[idx].gramos + gramos).toFixed(4)),
          pureza,
        };
        return copia;
      }
      return [
        ...prev,
        {
          id_materia_prima: mpSeleccionada.id,
          nombre: mpSeleccionada.nombre,
          estrato: estratoActivo,
          gramos,
          pureza,
        },
      ];
    });

    setGramosInput('');
    mostrarToast(`${mpSeleccionada.nombre} añadido a ${ESTRATO_STYLES[estratoActivo].label}`);
  };

  const handleQuitarIngrediente = (idMp: number, estrato: EstratoPiramide) => {
    setIngredientes((prev) =>
      prev.filter((it) => !(it.id_materia_prima === idMp && it.estrato === estrato))
    );
  };

  const handleGuardar = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!nombre.trim()) {
      setError('Debe ingresar el nombre de la formulación.');
      return;
    }
    if (!piramideValida) {
      setError('La distribución teórica de la pirámide debe sumar exactamente 100%.');
      return;
    }

    if (!esAcorde) {
      if (
        gramosPorEstrato.SALIDA <= 0 ||
        gramosPorEstrato.CORAZON <= 0 ||
        gramosPorEstrato.FONDO <= 0
      ) {
        setError(
          'Un perfume completo requiere al menos un ingrediente en Salida, Corazón y Fondo.'
        );
        return;
      }
    } else if (ingredientes.length === 0) {
      setError('Debe agregar al menos un ingrediente al acorde.');
      return;
    }

    const payload = {
      nombre: nombre.trim(),
      tipo: tipoFormulacion,
      id_familia: idFamilia,
      pct_notas_salida: pctSalida,
      pct_notas_corazon: pctCorazon,
      pct_notas_fondo: pctFondo,
      concentracion_final: esAcorde ? 100 : concentracionObjetivo,
      notas: notas.trim() || null,
      tags,
      ingredientes: ingredientes.map((it) => ({
        id_materia_prima: it.id_materia_prima,
        estrato: it.estrato,
        gramos: it.gramos,
      })),
    };

    setGuardando(true);
    const res =
      idEditando !== null
        ? await actualizarFormula(idEditando, payload)
        : await crearFormula(payload);
    setGuardando(false);

    if (!res.ok) {
      setError(res.error ?? 'Error al guardar en la base de datos.');
      return;
    }

    const etiqueta = esAcorde ? 'Acorde' : 'Perfume';
    mostrarToast(
      idEditando !== null
        ? `✓ ${etiqueta} "${capitalizarNombre(nombre)}" actualizado con éxito`
        : `✓ ${etiqueta} "${capitalizarNombre(nombre)}" guardado con éxito`
    );
    resetearFormulario();
    void refreshData();
  };

  return (
    <div className="space-y-6">
      {/* Toast flotante */}
      {toast && (
        <div
          role="status"
          className="fixed right-4 top-16 z-50 max-w-sm rounded-2xl border border-pa-success-stroke bg-pa-success-bg px-4 py-3 text-xs font-semibold text-pa-success-text shadow-xl md:top-6"
        >
          {toast}
        </div>
      )}

      {/* Cabecera */}
      <header className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="pa-overline">
            {esAcorde ? 'BLOQUE AROMÁTICO · SUBMEZCLA' : 'FRAGANCIA COMPLETA'}
          </p>
          <h1 className="mt-1 font-serif text-3xl font-bold text-pa-text">
            {idEditando !== null
              ? `Editar ${esAcorde ? 'Acorde' : 'Perfume'}`
              : esAcorde
                ? 'Nuevo Acorde'
                : 'Nuevo Perfume'}
          </h1>
        </div>

        {idEditando !== null && (
          <button
            type="button"
            onClick={resetearFormulario}
            className="pa-btn-outline inline-flex items-center gap-1.5 self-start px-3.5 py-2 text-xs sm:self-auto"
          >
            <X className="h-3.5 w-3.5" />
            Cancelar edición
          </button>
        )}
      </header>

      {/* Selector de tipo de formulación (limpio, sin badges innecesarios) */}
      <section aria-label="Tipo de formulación" className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <button
          type="button"
          onClick={() => cambiarTipoFormulacion('PERFUME')}
          className={`flex items-start gap-3.5 rounded-2xl border p-4 text-left transition ${
            !esAcorde
              ? 'border-2 border-pa-gold bg-pa-surface shadow-md'
              : 'border-pa-border bg-pa-surface/60 hover:border-pa-outline'
          }`}
        >
          <div
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
              !esAcorde
                ? 'bg-pa-gold-container text-pa-gold'
                : 'bg-pa-surface-2 text-pa-text-2'
            }`}
          >
            <FlaskConical className="h-5 w-5" />
          </div>
          <div>
            <p className="text-sm font-bold text-pa-text">Perfume / Fragancia</p>
            <p className="mt-0.5 text-xs text-pa-text-2">
              Fórmula completa con pirámide en Salida, Corazón y Fondo y concentración comercial.
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => cambiarTipoFormulacion('ACORDE')}
          className={`flex items-start gap-3.5 rounded-2xl border p-4 text-left transition ${
            esAcorde
              ? 'border-2 border-pa-gold bg-pa-surface shadow-md'
              : 'border-pa-border bg-pa-surface/60 hover:border-pa-outline'
          }`}
        >
          <div
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
              esAcorde
                ? 'bg-pa-gold-container text-pa-gold'
                : 'bg-pa-surface-2 text-pa-text-2'
            }`}
          >
            <Layers className="h-5 w-5" />
          </div>
          <div>
            <p className="text-sm font-bold text-pa-text">Acorde Aromático</p>
            <p className="mt-0.5 text-xs text-pa-text-2">
              Submezcla concentrada (100%) reutilizable como materia prima en futuras fragancias.
            </p>
          </div>
        </button>
      </section>

      {/* Biblioteca colapsable de fórmulas / acordes guardados */}
      <section className="pa-card overflow-hidden">
        <button
          type="button"
          onClick={() => setBibliotecaAbierta((v) => !v)}
          className="flex w-full items-center justify-between px-5 py-4 text-left transition hover:bg-pa-surface-2/60"
        >
          <div>
            <p className="pa-overline">
              {esAcorde
                ? 'BIBLIOTECA DE ACORDES GUARDADOS'
                : 'BIBLIOTECA DE PERFUMES GUARDADOS'}
            </p>
            <p className="mt-0.5 text-xs text-pa-text-2">
              {bibliotecaFiltrada.length}{' '}
              {bibliotecaFiltrada.length === 1 ? 'registro guardado' : 'registros guardados'}
            </p>
          </div>
          <span className="inline-flex items-center gap-1 text-xs font-bold text-pa-gold-light">
            {bibliotecaAbierta ? (
              <>
                Ocultar guardadas <ChevronUp className="h-4 w-4" />
              </>
            ) : (
              <>
                Ver guardadas <ChevronDown className="h-4 w-4" />
              </>
            )}
          </span>
        </button>

        {bibliotecaAbierta && (
          <div className="border-t border-pa-border p-4 space-y-2.5">
            {bibliotecaFiltrada.length === 0 ? (
              <p className="py-2 text-center text-xs text-pa-hint">
                {esAcorde
                  ? 'Aún no hay acordes guardados.'
                  : 'Aún no hay perfumes guardados.'}
              </p>
            ) : (
              bibliotecaFiltrada.map((f) => (
                <div
                  key={f.id}
                  className="flex flex-col gap-3 rounded-2xl border border-pa-border bg-pa-surface-2 p-3.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-pa-text">{f.nombre}</p>
                    <p className="mt-0.5 text-xs text-pa-text-2">
                      Salida {Number(f.pct_notas_salida).toFixed(0)}% · Corazón{' '}
                      {Number(f.pct_notas_corazon).toFixed(0)}% · Fondo{' '}
                      {Number(f.pct_notas_fondo).toFixed(0)}%
                      {f.tipo === 'PERFUME'
                        ? ` · ${Number(f.concentracion_final).toFixed(0)}% conc.`
                        : ' · Concentrado 100%'}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      onClick={() => cargarParaEdicion(f)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-pa-border bg-pa-surface px-3 py-1.5 text-xs font-semibold text-pa-text-2 transition hover:border-pa-gold hover:text-pa-gold"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Editar
                    </button>
                    <Link
                      href={`/simulador?formula=${f.id}`}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-pa-gold-container px-3 py-1.5 text-xs font-bold text-pa-gold-light transition hover:brightness-110"
                    >
                      <Radar className="h-3.5 w-3.5" />
                      Simular →
                    </Link>
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </section>

      {error && (
        <div
          role="alert"
          className="rounded-2xl border border-pa-danger-stroke bg-pa-danger-bg px-4 py-3 text-sm font-medium text-pa-danger-text"
        >
          {error}
        </div>
      )}

      {/* Formulario de Formulación */}
      <form onSubmit={handleGuardar} className="space-y-5">
        {/* Paso 1: Identidad y Concentración */}
        <section className="pa-card space-y-5 p-5 sm:p-6">
          <p className="pa-overline">1. IDENTIDAD Y FAMILIA OLFATIVA</p>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="formula-nombre"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-pa-text-2"
              >
                {esAcorde ? 'Nombre del acorde' : 'Nombre del perfume'}
              </label>
              <input
                id="formula-nombre"
                type="text"
                required
                value={nombre}
                onChange={(e) => setNombre(e.target.value)}
                placeholder={
                  esAcorde ? 'Ej: Acorde Cuero, Acorde Ámbar' : "Ej: Nuit d'Ambre Nº 4"
                }
                className="pa-input w-full px-4 py-3 text-sm"
              />
            </div>

            <div>
              <label
                htmlFor="formula-familia"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-pa-text-2"
              >
                Familia olfativa principal
              </label>
              <select
                id="formula-familia"
                value={idFamilia}
                onChange={(e) => setIdFamilia(Number(e.target.value))}
                className="pa-input w-full px-4 py-3 text-sm"
              >
                {familias.map((fam) => (
                  <option key={fam.id} value={fam.id}>
                    {fam.nombre}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Selector de Concentración Comercial (solo Perfumes) */}
          {!esAcorde && (
            <div className="pt-1">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-pa-text-2">
                  Concentración objetivo
                </span>
                <span className="text-xs font-bold text-pa-gold-light">
                  {concentracionObjetivo.toFixed(1)}% esencia
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                {CONCENTRACION_PRESETS.map((preset) => {
                  const activo = Math.abs(concentracionObjetivo - preset.pct) < 0.5;
                  return (
                    <button
                      key={preset.codigo}
                      type="button"
                      onClick={() => setConcentracionObjetivo(preset.pct)}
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
            </div>
          )}
        </section>

        {/* Paso 2: Pirámide Olfativa Teórica */}
        <section className="pa-card space-y-4 p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="pa-overline">2. DISTRIBUCIÓN TEÓRICA DE PIRÁMIDE</p>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold ${
                piramideValida
                  ? 'border-pa-gold-muted bg-pa-gold-container text-pa-gold-light'
                  : 'border-pa-danger-stroke bg-pa-danger-bg text-pa-danger-text'
              }`}
            >
              <Scale className="h-3.5 w-3.5" />
              Total: {totalPiramide.toFixed(0)}%
            </span>
          </div>

          <p className="text-xs leading-relaxed text-pa-text-2">
            {esAcorde
              ? 'Acorde aromático: podés estructurar una submezcla concentrada en uno o varios estratos (la suma debe dar 100%).'
              : 'Proporción recomendada: Fondo 65% mínimo (sin base sólida el perfume cae rápidamente), Corazón 20% y Salida 15%.'}
          </p>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label
                htmlFor="pct-salida"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-pa-text-2"
              >
                Salida (%)
              </label>
              <input
                id="pct-salida"
                type="number"
                min="0"
                max="100"
                step="1"
                value={pctSalidaStr}
                onChange={(e) => setPctSalidaStr(e.target.value)}
                className="pa-input w-full px-3 py-2.5 text-center text-base font-bold"
              />
            </div>

            <div>
              <label
                htmlFor="pct-corazon"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-pa-text-2"
              >
                Corazón (%)
              </label>
              <input
                id="pct-corazon"
                type="number"
                min="0"
                max="100"
                step="1"
                value={pctCorazonStr}
                onChange={(e) => setPctCorazonStr(e.target.value)}
                className="pa-input w-full px-3 py-2.5 text-center text-base font-bold"
              />
            </div>

            <div>
              <label
                htmlFor="pct-fondo"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-pa-text-2"
              >
                Fondo (%)
              </label>
              <input
                id="pct-fondo"
                type="number"
                min="0"
                max="100"
                step="1"
                value={pctFondoStr}
                onChange={(e) => setPctFondoStr(e.target.value)}
                className="pa-input w-full px-3 py-2.5 text-center text-base font-bold"
              />
            </div>
          </div>
        </section>

        {/* Paso 3: Composición e Ingredientes */}
        <section className="pa-card space-y-5 p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="pa-overline">3. COMPONENTES Y PESAJE</p>
            <span className="text-sm font-bold text-pa-gold-light">
              Total: {totalPesajeGramos.toFixed(2)} g
            </span>
          </div>

          {/* Toggles de estrato */}
          <div className="grid grid-cols-3 gap-2 rounded-2xl border border-pa-border bg-pa-surface-2 p-1">
            {(['SALIDA', 'CORAZON', 'FONDO'] as EstratoPiramide[]).map((est) => {
              const activo = estratoActivo === est;
              return (
                <button
                  key={est}
                  type="button"
                  onClick={() => setEstratoActivo(est)}
                  className={`rounded-xl py-2 text-xs font-bold transition ${
                    activo
                      ? 'bg-pa-gold-container text-pa-gold-light'
                      : 'text-pa-text-2 hover:text-pa-text'
                  }`}
                >
                  {ESTRATO_STYLES[est].label}
                </button>
              );
            })}
          </div>

          {/* Selector de materia prima + gramos */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
            <div className="sm:col-span-7">
              <label
                htmlFor="select-mp"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-pa-text-2"
              >
                Insumo del boticario
              </label>
              <select
                id="select-mp"
                value={mpSeleccionada?.id ?? ''}
                onChange={(e) => {
                  setIdMpSeleccionada(Number(e.target.value));
                  setPreviewAcordeAbierto(false);
                }}
                className="pa-input w-full px-3.5 py-3 text-sm"
              >
                {materiasDisponibles.map((mp) => {
                  const esAc = (mp.tipo_materia_prima || '').toLowerCase() === 'acorde';
                  const pur =
                    Number(mp.pureza_concentracion) > 0
                      ? Number(mp.pureza_concentracion)
                      : 100;
                  return (
                    <option key={mp.id} value={mp.id}>
                      {esAc ? '[Acorde] ' : ''}
                      {mp.nombre} · Pureza {pur.toFixed(0)}%
                    </option>
                  );
                })}
              </select>
            </div>

            <div className="sm:col-span-3">
              <label
                htmlFor="gramos-ingrediente"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-pa-text-2"
              >
                Gramos (g)
              </label>
              <input
                id="gramos-ingrediente"
                type="number"
                min="0.01"
                step="0.01"
                value={gramosInput}
                onChange={(e) => setGramosInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAgregarIngrediente();
                  }
                }}
                placeholder="Ej: 2.50"
                className="pa-input w-full px-3.5 py-3 text-sm font-semibold"
              />
            </div>

            <div className="flex items-end sm:col-span-2">
              <button
                type="button"
                onClick={handleAgregarIngrediente}
                className="pa-btn-outline flex w-full items-center justify-center gap-1.5 py-3 text-xs font-bold"
              >
                <Plus className="h-4 w-4" />
                Añadir
              </button>
            </div>
          </div>

          {/* Info de pureza y stock del insumo seleccionado */}
          {mpSeleccionada && (
            <p className="text-xs text-pa-text-2">
              Pureza activa:{' '}
              <strong className="text-pa-gold-light">
                {(Number(mpSeleccionada.pureza_concentracion) || 100).toFixed(0)}%
              </strong>{' '}
              ·{' '}
              {(mpSeleccionada.tipo_materia_prima || '').toLowerCase() === 'acorde'
                ? 'Acorde aromático compuesto'
                : 'Materia prima pura'}{' '}
              ({Number(mpSeleccionada.stock_actual).toFixed(1)} g en stock)
            </p>
          )}

          {/* Vista previa desplegable de composición interna si es un Acorde */}
          {composicionAcordeSeleccionado && (
            <div className="rounded-2xl border border-pa-gold-muted/60 bg-pa-surface-2">
              <button
                type="button"
                onClick={() => setPreviewAcordeAbierto((v) => !v)}
                className="flex w-full items-center justify-between px-4 py-3 text-left"
              >
                <span className="text-xs font-bold text-pa-gold-light">
                  Composición interna del acorde «{composicionAcordeSeleccionado.nombre}»
                </span>
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-pa-text-2">
                  {previewAcordeAbierto ? (
                    <>
                      Ocultar fórmula <ChevronUp className="h-3.5 w-3.5" />
                    </>
                  ) : (
                    <>
                      Ver fórmula <ChevronDown className="h-3.5 w-3.5" />
                    </>
                  )}
                </span>
              </button>

              {previewAcordeAbierto && (
                <ul className="border-t border-pa-border px-4 py-3 space-y-1.5">
                  {composicionAcordeSeleccionado.detalles.map((d) => {
                    const nomComp =
                      mapaMP.get(d.id_materia_prima)?.nombre ??
                      `Insumo #${d.id_materia_prima}`;
                    return (
                      <li
                        key={d.id}
                        className="flex items-center justify-between text-xs text-pa-text-2"
                      >
                        <span>
                          • {capitalizarNombre(nomComp)} ({d.estrato})
                        </span>
                        <span className="font-semibold text-pa-gold-light">
                          {Number(d.porcentaje_total).toFixed(1)}%
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}

          {/* Lista de ingredientes asociados */}
          <div className="space-y-2 pt-1">
            {ingredientesOrdenados.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-pa-border py-8 text-center text-xs text-pa-hint">
                Todavía no añadiste ingredientes. Seleccioná un estrato, un insumo y los gramos
                para comenzar.
              </div>
            ) : (
              ingredientesOrdenados.map((item) => {
                const gramosActivos = item.gramos * (item.pureza / 100);
                const totalEstrato = gramosPorEstrato[item.estrato];
                const pctTeorico =
                  item.estrato === 'SALIDA'
                    ? pctSalida
                    : item.estrato === 'CORAZON'
                      ? pctCorazon
                      : pctFondo;
                const pctEnEsencia =
                  totalEstrato > 0 ? (item.gramos / totalEstrato) * pctTeorico : 0;
                const estStyle = ESTRATO_STYLES[item.estrato];

                return (
                  <div
                    key={`${item.id_materia_prima}-${item.estrato}`}
                    className="flex items-center justify-between gap-3 rounded-2xl border border-pa-border bg-pa-surface-2 px-4 py-3"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`rounded-md border px-2 py-0.5 text-[10px] font-bold tracking-wider ${estStyle.pillClass}`}
                        >
                          {estStyle.label}
                        </span>
                        <p className="truncate text-sm font-bold text-pa-text">
                          {capitalizarNombre(item.nombre)} · Pureza {item.pureza.toFixed(0)}%
                        </p>
                      </div>
                      <p className="mt-1 text-xs text-pa-text-2">
                        {gramosActivos.toFixed(2)} g activo · {pctEnEsencia.toFixed(1)}% esencia
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-3">
                      <div className="text-right">
                        <p className="text-sm font-bold text-pa-gold-light">
                          {item.gramos.toFixed(2)} g
                        </p>
                        <p className="text-[10px] text-pa-hint">balanza</p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          handleQuitarIngrediente(item.id_materia_prima, item.estrato)
                        }
                        aria-label={`Quitar ${item.nombre}`}
                        className="rounded-xl p-2 text-pa-text-2 transition hover:bg-pa-danger-bg hover:text-pa-danger-text"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>

        {/* Notas y palabras clave de la fórmula */}
        <section className="pa-card space-y-4 p-5 sm:p-6">
          <div className="flex items-center justify-between gap-2">
            <p className="pa-overline">
              {esAcorde
                ? 'NOTAS DEL ACORDE Y PALABRAS CLAVE'
                : 'NOTAS DE LA FÓRMULA Y PALABRAS CLAVE'}
            </p>
            <span className="text-[11px] font-medium text-pa-hint">Opcional</span>
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <label
                htmlFor="formula-notas"
                className="text-xs font-semibold uppercase tracking-wider text-pa-text-2"
              >
                Concepto, inspiración y evolución en piel
              </label>
              <span className="text-[11px] tabular-nums text-pa-hint">
                {notas.length}/1500
              </span>
            </div>
            <textarea
              id="formula-notas"
              rows={3}
              maxLength={1500}
              value={notas}
              onChange={(e) => setNotas(e.target.value)}
              placeholder="Ej: Inspirado en una costa mediterránea al atardecer; salida chispeante y fondo resinoso seco..."
              className="pa-input w-full resize-y px-4 py-3 text-sm leading-relaxed"
            />
          </div>

          <TagInput
            id="formula-tags"
            label="Palabras clave (Tags)"
            value={tags}
            onChange={setTags}
            placeholder="Ej: verano, marino, unisex, noche"
          />
        </section>

        {/* Botón Guardar */}
        <div className="flex justify-end">
          <button
            type="submit"
            disabled={guardando}
            className="pa-btn-primary inline-flex w-full items-center justify-center gap-2 px-6 py-3.5 text-sm sm:w-auto"
          >
            <Save className="h-4 w-4" />
            {guardando
              ? 'Guardando...'
              : idEditando !== null
                ? 'Actualizar Fórmula'
                : esAcorde
                  ? 'Guardar Acorde'
                  : 'Guardar Perfume'}
          </button>
        </div>
      </form>
    </div>
  );
}
