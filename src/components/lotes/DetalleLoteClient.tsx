'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  CheckCircle2,
  Droplets,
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
import { certificarAvanceLote } from '@/app/(app)/lotes/actions';
import { usePerfumArtData } from '@/components/providers/PerfumArtDataProvider';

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
  const { refreshData } = usePerfumArtData();
  const [estadoActual, setEstadoActual] = useState<EstadoLote>(lote.estado);
  const [modalAvanzarAbierto, setModalAvanzarAbierto] = useState(false);
  const [avanzando, setAvanzando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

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
  const proximoEstado: EstadoLote = esAcorde || yaMadurado ? 'EMBOTELLADO' : 'MADURADO';

  const pctProgreso =
    yaEmbotellado || yaMadurado
      ? 100
      : Math.min(100, Math.max(3, Math.round((diaActual * 100) / diasTotales)));

  const faseTexto = yaEmbotellado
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

  const badgeProgresoTexto = yaEmbotellado
    ? '100% Completado'
    : yaMadurado
      ? '100% Madurado'
      : `Día ${diaActual} de ${diasTotales} (${pctProgreso}%)`;

  const subtituloEstado = yaEmbotellado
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
      <section className="pa-card space-y-3 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-bold text-pa-text">{faseTexto}</p>
          <span className="rounded-full bg-pa-gold-container px-3 py-1 text-xs font-bold text-pa-gold-light">
            {badgeProgresoTexto}
          </span>
        </div>

        <div className="h-2.5 w-full overflow-hidden rounded-full bg-pa-surface-2">
          <div
            className="h-full rounded-full bg-pa-gold transition-all"
            style={{ width: `${pctProgreso}%` }}
          />
        </div>

        <p className="text-xs text-pa-text-2">{subtituloEstado}</p>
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

      {/* Botón Avanzar Lote */}
      <div className="pt-1">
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
      </div>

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
