'use client';

import { useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  ArrowLeft,
  Ban,
  BookOpenText,
  CalendarPlus,
  CheckCircle2,
  CopyPlus,
  Droplets,
  Save,
  Sparkles,
  X,
} from 'lucide-react';
import type {
  EstadoLote,
  FormulaDetalle,
  LoteProduccion,
  MateriaPrima,
} from '@/types/database';
import {
  DENSIDAD_ALCOHOL,
  DENSIDAD_ESENCIA,
  DENSIDAD_SOLVENTE_SIN_ALCOHOL,
  calcularDiaMaceracion,
  capitalizarNombre,
  esSolventeAlcoholico,
  obtenerCategoriaConcentracion,
} from '@/types/database';
import {
  actualizarNotasYTagsLote,
  certificarAvanceLote,
  descartarLote,
} from '@/app/(app)/lotes/actions';
import { duplicarFormulaComoVersion } from '@/app/(app)/formulacion/actions';
import { usePerfumArtData } from '@/components/providers/PerfumArtDataProvider';
import { TagInput } from '@/components/ui/TagInput';

interface DetalleLoteClientProps {
  lote: LoteProduccion;
  detallesFormula: FormulaDetalle[];
  materiasPrimas: MateriaPrima[];
}

function formatearFechaCorta(date: Date): string {
  if (Number.isNaN(date.getTime())) return '--/--/--';
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const yy = String(date.getFullYear()).slice(-2);
  return `${dd}/${mm}/${yy}`;
}

export function DetalleLoteClient({
  lote,
  detallesFormula,
  materiasPrimas,
}: DetalleLoteClientProps) {
  const router = useRouter();
  const { refreshData } = usePerfumArtData();
  const [estadoActual, setEstadoActual] = useState<EstadoLote>(lote.estado);
  const [motivoDescarteActual, setMotivoDescarteActual] = useState<string | null>(
    lote.motivo_descarte ?? null
  );
  const [modalAvanzarAbierto, setModalAvanzarAbierto] = useState(false);
  const [avanzando, setAvanzando] = useState(false);
  const [modalDescartarAbierto, setModalDescartarAbierto] = useState(false);
  const [motivoDescarteInput, setMotivoDescarteInput] = useState('');
  const [descartando, setDescartando] = useState(false);
  const [duplicando, setDuplicando] = useState(false);
  const [notasLote, setNotasLote] = useState<string>(lote.notas ?? '');
  const [tagsLote, setTagsLote] = useState<string[]>(
    Array.isArray(lote.tags) ? lote.tags : []
  );
  const [guardandoBitacora, setGuardandoBitacora] = useState(false);
  const [errorBitacora, setErrorBitacora] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [errorDescarte, setErrorDescarte] = useState<string | null>(null);
  const [errorDuplicado, setErrorDuplicado] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const notasLoteRef = useRef<HTMLTextAreaElement>(null);

  const esAcorde = lote.es_acorde || lote.formula?.tipo === 'ACORDE';
  const volumenTotal = Number(lote.volumen_total_ml);
  const concPct = Number(lote.concentracion_pct) || 20;
  const catConc = obtenerCategoriaConcentracion(concPct);

  const fechaInicio = new Date(lote.fecha_elaboracion);
  const diasTotales = esAcorde ? 14 : 35;
  const diaActual = calcularDiaMaceracion(lote.fecha_elaboracion, diasTotales);
  const fechaEst = new Date(fechaInicio.getTime());
  fechaEst.setDate(fechaEst.getDate() + diasTotales);

  // Cálculos exactos de esencia y solvente usando la concentración y solvente reales del lote
  const mlEsencia = esAcorde ? 0 : volumenTotal * (concPct / 100);
  const gramosEsencia = esAcorde ? volumenTotal : mlEsencia * DENSIDAD_ESENCIA;
  const mlSolvente = esAcorde ? 0 : volumenTotal * ((100 - concPct) / 100);
  const nombreSolvente = lote.solvente?.nombre ?? 'Alcohol de Cereal 96°';
  const conAlcohol = esSolventeAlcoholico(nombreSolvente);
  const gramosSolvente =
    mlSolvente * (conAlcohol ? DENSIDAD_ALCOHOL : DENSIDAD_SOLVENTE_SIN_ALCOHOL);
  const graduacionFinal = conAlcohol ? ((100 - concPct) / 100) * 96 : 0;

  const mapaMP = new Map<number, MateriaPrima>();
  for (const mp of materiasPrimas) mapaMP.set(mp.id, mp);

  // Agrupar insumos consumidos en 3 bloques únicos (Salida, Corazón, Fondo)
  const salidaList = detallesFormula.filter((d) => d.estrato === 'SALIDA');
  const corazonList = detallesFormula.filter((d) => d.estrato === 'CORAZON');
  const fondoList = detallesFormula.filter((d) => d.estrato === 'FONDO');

  // Progreso y textos de estado
  const yaMadurado = estadoActual === 'MADURADO';
  const yaEmbotellado = estadoActual === 'EMBOTELLADO';
  const estaDescartado = estadoActual === 'DESCARTADO';
  const puedeDescartar = estadoActual === 'MACERACION' || estadoActual === 'MADURADO';
  const proximoEstado: EstadoLote = esAcorde || yaMadurado ? 'EMBOTELLADO' : 'MADURADO';

  const pctProgreso = estaDescartado
    ? 100
    : yaEmbotellado || yaMadurado
      ? 100
      : Math.min(100, Math.max(3, Math.round((diaActual * 100) / diasTotales)));

  const faseTexto = estaDescartado
    ? 'Lote Descartado'
    : yaEmbotellado
      ? esAcorde
        ? '✓ Acorde Madurado e Incorporado'
        : '✓ Lote Embotellado y Etiquetado'
      : yaMadurado
        ? esAcorde
          ? '✓ Integración Molecular Completada'
          : '✓ Filtrado en Frío Completado · Listo para Embotellar'
        : esAcorde
          ? 'Maduración en Concentrado Puro'
          : diaActual <= 14
            ? 'Fase 1: Maceración en Frío'
            : 'Fase 2: Filtrado y Maduración';

  const badgeProgresoTexto = estaDescartado
    ? 'DESCARTADO'
    : yaEmbotellado
      ? '100% Completado'
      : yaMadurado
        ? '100% Madurado'
        : `Día ${diaActual} de ${diasTotales} (${pctProgreso}%)`;

  const subtituloEstado = estaDescartado
    ? 'Lote cerrado por descarte · El stock consumido no regresó al inventario'
    : yaEmbotellado
      ? esAcorde
        ? 'Estado: Concentrado listo para formular perfumes'
        : 'Estado: Producto terminado listo para despacho'
      : yaMadurado
        ? esAcorde
          ? 'Acción requerida: Confirmar disponibilidad en boticario'
          : 'Acción requerida: Proceder al llenado de frascos'
        : `${esAcorde ? 'Est. Disponible' : 'Est. Envasado'}: ${formatearFechaCorta(fechaEst)}`;

  const textoBotonAvanzar = yaEmbotellado
    ? esAcorde
      ? '✓ Acorde Listo en Inventario'
      : '✓ Lote Ya Embotellado'
    : yaMadurado
      ? esAcorde
        ? 'Confirmar Acorde Disponible'
        : 'Marcar como Embotellado Finalizado'
      : esAcorde
        ? 'Certificar Maduración de Acorde'
        : 'Avanzar a Filtrado y Embotellado';

  const handleConfirmarAvance = async () => {
    setError(null);
    setAvanzando(true);
    const res = await certificarAvanceLote(lote.id, proximoEstado);
    setAvanzando(false);

    if (!res.ok) {
      setError(res.error ?? 'No se pudo actualizar el estado del lote.');
      return;
    }

    setEstadoActual(res.estado ?? proximoEstado);
    setModalAvanzarAbierto(false);
    setToast(
      res.acordeIncorporado
        ? '✓ Acorde certificado y acreditado automáticamente en tu Inventario'
        : proximoEstado === 'EMBOTELLADO'
          ? '✓ Lote marcado como EMBOTELLADO'
          : '✓ Lote marcado como LISTO PARA EMBOTELLAR'
    );
    void refreshData();
  };

  const handleConfirmarDescarte = async () => {
    setErrorDescarte(null);
    setDescartando(true);
    const res = await descartarLote(lote.id, motivoDescarteInput);
    setDescartando(false);

    if (!res.ok) {
      setErrorDescarte(res.error ?? 'No se pudo marcar el lote como descartado.');
      return;
    }

    setEstadoActual('DESCARTADO');
    setMotivoDescarteActual(res.motivoDescarte ?? null);
    setModalDescartarAbierto(false);
    setMotivoDescarteInput('');
    setToast('Lote marcado como DESCARTADO. Podés crear una versión corregida (v2) para iterar la fórmula.');
    void refreshData();
  };

  const handleCrearVersionCorregida = async () => {
    setErrorDuplicado(null);
    setDuplicando(true);
    const contextoCorreccion =
      estaDescartado && motivoDescarteActual
        ? {
            codigoLote: lote.codigo_lote,
            motivoDescarte: motivoDescarteActual,
          }
        : undefined;
    const res = await duplicarFormulaComoVersion(lote.id_formula, contextoCorreccion);

    if (!res.ok || !res.id) {
      setDuplicando(false);
      setErrorDuplicado(res.error ?? 'No se pudo crear la versión corregida de la fórmula.');
      return;
    }

    await refreshData();
    router.push(`/formulacion/${res.id}/editar`);
  };

  const handleInsertarFechaHoy = () => {
    const hoy = new Date();
    const dd = String(hoy.getDate()).padStart(2, '0');
    const mm = String(hoy.getMonth() + 1).padStart(2, '0');
    const marca = `[${dd}/${mm}] `;
    setNotasLote((prev) => {
      const separador = prev.length === 0 || prev.endsWith('\n') ? '' : '\n';
      return `${prev}${separador}${marca}`.slice(0, 2000);
    });
    window.requestAnimationFrame(() => {
      const el = notasLoteRef.current;
      if (el) {
        el.focus();
        el.setSelectionRange(el.value.length, el.value.length);
      }
    });
  };

  const handleGuardarBitacora = async () => {
    setErrorBitacora(null);
    setGuardandoBitacora(true);
    const res = await actualizarNotasYTagsLote(lote.id, {
      notas: notasLote.trim() || null,
      tags: tagsLote,
    });
    setGuardandoBitacora(false);

    if (!res.ok) {
      setErrorBitacora(res.error ?? 'No se pudo guardar la bitácora del lote.');
      return;
    }

    setNotasLote(res.notas ?? '');
    setTagsLote(res.tags ?? []);
    setToast('✓ Bitácora de maceración y palabras clave guardadas');
    void refreshData();
  };

  const renderBloqueEstrato = (
    titulo: string,
    prefijoLote: string,
    dotColor: string,
    lista: FormulaDetalle[]
  ) => {
    if (lista.length === 0) return null;
    const totalGramos = lista.reduce(
      (s, d) => s + (Number(d.porcentaje_total) / 100) * gramosEsencia,
      0
    );
    const totalPct = lista.reduce((s, d) => s + Number(d.porcentaje_total), 0);

    return (
      <div className="rounded-2xl border border-pa-border bg-pa-surface-2 p-4">
        <div className="mb-3 flex items-center justify-between gap-2">
          <span className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-pa-text">
            <span className={`h-2 w-2 rounded-full ${dotColor}`} />
            {titulo}
          </span>
          <span className="text-xs font-bold text-pa-gold-light">
            {totalPct.toFixed(0)}% · {totalGramos.toFixed(2)} g
          </span>
        </div>

        <ul className="divide-y divide-pa-border/60">
          {lista.map((d) => {
            const mp = mapaMP.get(d.id_materia_prima);
            const nom = mp?.nombre ?? `Insumo #${d.id_materia_prima}`;
            const loteOrigen =
              mp?.numero_lote_proveedor?.trim() || `#${prefijoLote}-${d.id_materia_prima}`;
            const gramosInsumo = (Number(d.porcentaje_total) / 100) * gramosEsencia;

            return (
              <li
                key={d.id}
                className="flex items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-pa-text">
                    {capitalizarNombre(nom)}
                  </p>
                  <p className="text-[11px] text-pa-hint">Lote {loteOrigen}</p>
                </div>
                <div className="shrink-0 text-right">
                  <p className="text-sm font-bold text-pa-gold-light">
                    {gramosInsumo.toFixed(2)} g
                  </p>
                  <p className="text-[11px] text-pa-hint">
                    {Number(d.porcentaje_total).toFixed(1)}%
                  </p>
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    );
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      {toast && (
        <div
          role="status"
          className="rounded-2xl border border-pa-success-stroke bg-pa-success-bg px-4 py-3 text-xs font-semibold text-pa-success-text"
        >
          {toast}
        </div>
      )}

      {/* Cabecera limpia (sin botón de guardar) */}
      <header className="flex items-start gap-3">
        <Link
          href="/lotes"
          className="mt-1 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-pa-border bg-pa-surface text-pa-text-2 transition hover:border-pa-gold hover:text-pa-gold"
          aria-label="Volver a lotes"
        >
          <ArrowLeft className="h-5 w-5" />
        </Link>
        <div className="min-w-0">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-pa-gold-muted bg-pa-gold-container px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-pa-gold-light">
            ● {lote.codigo_lote} ·{' '}
            {esAcorde ? 'PURO 100%' : `${catConc.codigo} ${concPct.toFixed(1)}%`}
          </span>
          <h1 className="mt-2 font-serif text-3xl font-bold text-pa-text">
            {capitalizarNombre(lote.formula?.nombre ?? `Fórmula #${lote.id_formula}`)}
          </h1>
        </div>
      </header>

      {/* Tarjeta de estado de maceración */}
      <section
        className={`pa-card space-y-3 p-5 sm:p-6 ${
          estaDescartado ? 'border-pa-danger-stroke/70' : ''
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p
            className={`text-sm font-bold ${
              estaDescartado ? 'text-pa-danger-text' : 'text-pa-text'
            }`}
          >
            {faseTexto}
          </p>
          <span
            className={`rounded-full px-3 py-1 text-xs font-bold ${
              estaDescartado
                ? 'border border-pa-danger-stroke/70 bg-pa-danger-bg text-pa-danger-text'
                : 'bg-pa-gold-container text-pa-gold-light'
            }`}
          >
            {badgeProgresoTexto}
          </span>
        </div>

        <div className="h-2.5 w-full overflow-hidden rounded-full bg-pa-surface-2">
          <div
            className={`h-full rounded-full transition-all ${
              estaDescartado ? 'bg-pa-danger-stroke/80' : 'bg-pa-gold'
            }`}
            style={{ width: `${pctProgreso}%` }}
          />
        </div>

        <p className="text-xs text-pa-text-2">{subtituloEstado}</p>

        {estaDescartado && motivoDescarteActual && (
          <div className="rounded-xl border border-pa-danger-stroke/50 bg-pa-danger-bg/60 px-3.5 py-2.5 text-xs text-pa-danger-text">
            <span className="font-bold uppercase tracking-wider text-[10px] opacity-85">
              Motivo del descarte:
            </span>
            <p className="mt-0.5 leading-relaxed">{motivoDescarteActual}</p>
          </div>
        )}
      </section>

      {/* Métricas técnicas del lote (sin Operador ni Vehículo Transportador) */}
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="pa-card p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-pa-hint">
            Fecha de pesaje
          </p>
          <p className="mt-1 text-base font-bold text-pa-text">
            {formatearFechaCorta(fechaInicio)}
          </p>
        </div>

        <div className="pa-card p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-pa-hint">
            {esAcorde ? 'Masa total' : 'Volumen total'}
          </p>
          <p className="mt-1 text-base font-bold text-pa-gold-light">
            {volumenTotal.toFixed(1)} {esAcorde ? 'g' : 'ml'}
          </p>
        </div>

        <div className="pa-card p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-pa-hint">
            Dosificación
          </p>
          <p className="mt-1 text-sm font-bold text-pa-text">
            {lote.unidades_producidas}{' '}
            {esAcorde ? 'lote(s) concentrado' : 'frasco(s)'}
          </p>
        </div>

        <div className="pa-card p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-pa-hint">
            Concentrado
          </p>
          <p className="mt-1 text-base font-bold text-pa-gold-light">
            {gramosEsencia.toFixed(2)} g
          </p>
        </div>
      </section>

      {/* Bloque de Dilución y Excipientes (oculto en Acordes) */}
      {!esAcorde && (
        <section className="pa-card flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-pa-gold-container text-pa-gold">
              <Droplets className="h-5 w-5" />
            </div>
            <div>
              <p className="pa-overline">DILUCIÓN Y EXCIPIENTE</p>
              <p className="mt-0.5 text-sm font-bold text-pa-text">{nombreSolvente}</p>
              <p className="text-xs text-pa-text-2">
                {mlSolvente.toFixed(1)} ml · {gramosSolvente.toFixed(1)} g en balanza
              </p>
            </div>
          </div>

          <span className="self-start rounded-full border border-pa-border bg-pa-surface-2 px-3.5 py-1.5 text-xs font-bold text-pa-gold-light sm:self-auto">
            {conAlcohol
              ? `${graduacionFinal.toFixed(1)}° Vol. Final`
              : '0° Vol. (Sin alcohol)'}
          </span>
        </section>
      )}

      {/* Insumos consumidos agrupados en 3 bloques únicos */}
      <section className="pa-card space-y-4 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="pa-overline">TRAZABILIDAD DE FÓRMULA</p>
            <h2 className="mt-0.5 font-serif text-xl font-bold text-pa-text">
              Insumos Consumidos
            </h2>
          </div>
          <span className="text-xs font-bold text-pa-gold-light">
            {gramosEsencia.toFixed(2)} g {esAcorde ? 'totales' : 'conc.'}
          </span>
        </div>

        {detallesFormula.length === 0 ? (
          <p className="text-xs text-pa-hint">
            Sin desglose individual registrado para esta fórmula.
          </p>
        ) : (
          <div className="space-y-3">
            {renderBloqueEstrato('Notas de Salida', 'SA', 'bg-[#EAB308]', salidaList)}
            {renderBloqueEstrato('Notas de Corazón', 'CO', 'bg-[#F59E0B]', corazonList)}
            {renderBloqueEstrato('Notas de Fondo', 'FO', 'bg-pa-gold', fondoList)}
          </div>
        )}
      </section>

      {/* Bitácora de Maceración y Palabras Clave */}
      <section className="pa-card space-y-4 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <BookOpenText className="h-5 w-5 text-pa-gold" />
            <div>
              <p className="pa-overline">DIARIO DEL PERFUMISTA</p>
              <h2 className="mt-0.5 font-serif text-xl font-bold text-pa-text">
                Bitácora de Maceración y Palabras Clave
              </h2>
            </div>
          </div>

          <button
            type="button"
            disabled={guardandoBitacora}
            onClick={handleInsertarFechaHoy}
            className="inline-flex items-center gap-1.5 rounded-xl border border-pa-gold-muted/60 bg-pa-gold-container/60 px-3 py-1.5 text-xs font-semibold text-pa-gold-light transition hover:border-pa-gold hover:bg-pa-gold-container disabled:opacity-50"
          >
            <CalendarPlus className="h-3.5 w-3.5 text-pa-gold" />
            + Fecha de hoy
          </button>
        </div>

        <div>
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <label
              htmlFor="bitacora-lote-notas"
              className="text-xs font-semibold uppercase tracking-wider text-pa-text-2"
            >
              Observaciones de maceración y pruebas olfativas
            </label>
            <span className="text-[11px] tabular-nums text-pa-hint">
              {notasLote.length}/2000
            </span>
          </div>
          <textarea
            ref={notasLoteRef}
            id="bitacora-lote-notas"
            rows={4}
            maxLength={2000}
            value={notasLote}
            onChange={(e) => setNotasLote(e.target.value)}
            disabled={guardandoBitacora}
            placeholder="Ej: [14/12] La salida cítrica se integró mejor con el fondo ambarado. Probar en piel en 7 días..."
            className="pa-input w-full resize-y px-4 py-3 text-sm leading-relaxed"
          />
        </div>

        <TagInput
          id="bitacora-lote-tags"
          label="Palabras clave del lote"
          value={tagsLote}
          onChange={setTagsLote}
          disabled={guardandoBitacora}
          placeholder="Ej: prueba-1, invierno, cliente-vip"
        />

        {errorBitacora && (
          <div className="rounded-xl border border-pa-danger-stroke bg-pa-danger-bg px-3.5 py-2.5 text-xs text-pa-danger-text">
            {errorBitacora}
          </div>
        )}

        <div className="flex justify-end">
          <button
            type="button"
            disabled={guardandoBitacora}
            onClick={handleGuardarBitacora}
            className="pa-btn-outline inline-flex items-center gap-2 px-4 py-2.5 text-xs font-bold"
          >
            <Save className="h-4 w-4 text-pa-gold" />
            {guardandoBitacora ? 'Guardando bitácora...' : 'Guardar Bitácora'}
          </button>
        </div>
      </section>

      {errorDuplicado && (
        <div className="rounded-2xl border border-pa-danger-stroke bg-pa-danger-bg px-4 py-3 text-xs font-medium text-pa-danger-text">
          {errorDuplicado}
        </div>
      )}

      {/* Acciones del lote */}
      <div className="space-y-3 pt-1">
        {estaDescartado ? (
          <button
            type="button"
            disabled={duplicando}
            onClick={handleCrearVersionCorregida}
            className="pa-btn-primary flex w-full items-center justify-center gap-2 py-4 text-sm sm:mx-auto sm:max-w-md"
          >
            <CopyPlus className="h-5 w-5" />
            {duplicando ? 'Creando nueva versión...' : 'Crear versión corregida (v2)'}
          </button>
        ) : (
          <>
            <button
              type="button"
              disabled={yaEmbotellado}
              onClick={() => {
                setError(null);
                setModalAvanzarAbierto(true);
              }}
              className="pa-btn-primary flex w-full items-center justify-center gap-2 py-4 text-sm sm:mx-auto sm:max-w-md"
            >
              {yaEmbotellado ? (
                <CheckCircle2 className="h-5 w-5" />
              ) : (
                <Sparkles className="h-5 w-5" />
              )}
              {textoBotonAvanzar}
            </button>

            <div className="flex flex-col items-center justify-center gap-2.5 sm:flex-row">
              <button
                type="button"
                disabled={duplicando}
                onClick={handleCrearVersionCorregida}
                className="pa-btn-outline inline-flex w-full items-center justify-center gap-2 px-4 py-2.5 text-xs font-bold sm:w-auto"
              >
                <CopyPlus className="h-4 w-4 text-pa-gold" />
                {duplicando ? 'Creando versión...' : 'Crear versión corregida (v2)'}
              </button>

              {puedeDescartar && (
                <button
                  type="button"
                  onClick={() => {
                    setErrorDescarte(null);
                    setMotivoDescarteInput('');
                    setModalDescartarAbierto(true);
                  }}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-pa-danger-stroke/70 bg-pa-danger-bg/50 px-4 py-2.5 text-xs font-bold text-pa-danger-text transition hover:border-pa-danger-stroke hover:bg-pa-danger-bg sm:w-auto"
                >
                  <Ban className="h-4 w-4" />
                  Marcar como descartado
                </button>
              )}
            </div>
          </>
        )}
      </div>

      {/* Modal Descartar Lote */}
      {modalDescartarAbierto && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="titulo-modal-descartar"
          onClick={() => {
            if (!descartando) setModalDescartarAbierto(false);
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
                    CONTROL DE CALIDAD · DESCARTE
                  </p>
                  <h2
                    id="titulo-modal-descartar"
                    className="mt-0.5 font-serif text-2xl font-bold text-pa-text"
                  >
                    Descartar Lote
                  </h2>
                </div>
              </div>
              <button
                type="button"
                disabled={descartando}
                onClick={() => setModalDescartarAbierto(false)}
                className="rounded-xl p-2 text-pa-text-2 hover:bg-pa-surface-2 hover:text-pa-text disabled:opacity-40"
                aria-label="Cerrar"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 rounded-2xl border border-pa-danger-stroke/60 bg-pa-danger-bg/70 px-4 py-3 text-xs leading-relaxed text-pa-danger-text">
              El stock utilizado ya fue consumido y <strong>no volverá al inventario</strong>.
              El lote quedará registrado como descartado para tu historial de pruebas.
            </div>

            <div className="mt-4">
              <div className="mb-1.5 flex items-center justify-between">
                <label
                  htmlFor="motivo-descarte-input"
                  className="text-xs font-semibold uppercase tracking-wider text-pa-text-2"
                >
                  Motivo del descarte (opcional)
                </label>
                <span className="text-[11px] tabular-nums text-pa-hint">
                  {motivoDescarteInput.length}/300
                </span>
              </div>
              <textarea
                id="motivo-descarte-input"
                rows={3}
                maxLength={300}
                value={motivoDescarteInput}
                onChange={(e) => setMotivoDescarteInput(e.target.value)}
                disabled={descartando}
                placeholder="Ej: Exceso de Calone, tapó el corazón"
                className="pa-input w-full resize-none px-3.5 py-2.5 text-sm"
              />
            </div>

            {errorDescarte && (
              <div className="mt-3 rounded-xl border border-pa-danger-stroke bg-pa-danger-bg px-3.5 py-2.5 text-xs text-pa-danger-text">
                {errorDescarte}
              </div>
            )}

            <div className="mt-6 flex items-center justify-end gap-3">
              <button
                type="button"
                disabled={descartando}
                onClick={() => setModalDescartarAbierto(false)}
                className="pa-btn-outline px-4 py-2.5 text-xs font-bold"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={descartando}
                onClick={handleConfirmarDescarte}
                className="rounded-xl border border-pa-danger-stroke bg-pa-danger-bg px-5 py-2.5 text-xs font-bold text-pa-danger-text transition hover:brightness-110 disabled:opacity-50"
              >
                {descartando ? 'Descartando...' : 'Confirmar Descarte'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Avanzar Lote */}
      {modalAvanzarAbierto && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="titulo-modal-avanzar"
          onClick={() => setModalAvanzarAbierto(false)}
        >
          <div
            className="w-full max-w-md rounded-3xl border border-pa-gold-muted bg-pa-dialog p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="pa-overline">CONTROL DE CALIDAD · TALLER</p>
                <h2
                  id="titulo-modal-avanzar"
                  className="mt-1 font-serif text-2xl font-bold text-pa-text"
                >
                  {esAcorde
                    ? 'Certificar Maduración de Acorde'
                    : 'Certificar Avance de Lote'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setModalAvanzarAbierto(false)}
                className="rounded-xl p-2 text-pa-text-2 hover:bg-pa-surface-2 hover:text-pa-text"
                aria-label="Cerrar"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <p className="mt-3 text-sm leading-relaxed text-pa-text-2">
              {esAcorde
                ? '¿Confirmás que el acorde completó su reposo de integración en vidrio ámbar? Se acreditará automáticamente como materia prima disponible en tu Inventario.'
                : yaMadurado
                  ? '¿Confirmás que los frascos fueron llenados, sellados y etiquetados para marcar el lote como EMBOTELLADO?'
                  : '¿Confirmás el filtrado en frío (0.45 µm) para habilitar el lote como LISTO PARA EMBOTELLAR?'}
            </p>

            {error && (
              <div className="mt-4 rounded-xl border border-pa-danger-stroke bg-pa-danger-bg px-3.5 py-2.5 text-xs text-pa-danger-text">
                {error}
              </div>
            )}

            <div className="mt-6 flex items-center justify-end gap-3">
              <button
                type="button"
                disabled={avanzando}
                onClick={() => setModalAvanzarAbierto(false)}
                className="pa-btn-outline px-4 py-2.5 text-xs font-bold"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={avanzando}
                onClick={handleConfirmarAvance}
                className="pa-btn-primary px-5 py-2.5 text-xs font-bold"
              >
                {avanzando
                  ? 'Certificando...'
                  : esAcorde
                    ? 'Confirmar Acorde'
                    : yaMadurado
                      ? 'Finalizar Embotellado'
                      : 'Habilitar Embotellado'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
