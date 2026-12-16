'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Anchor,
  BookOpenText,
  Calculator,
  Droplets,
  FlaskConical,
  Heart,
  Pencil,
  Search,
  Sparkles,
  Sun,
  X,
} from 'lucide-react';
import {
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
} from 'recharts';
import type {
  FamiliaOlfativa,
  Formula,
  FormulaDetalle,
  MateriaPrima,
} from '@/types/database';
import { capitalizarNombre, obtenerCategoriaConcentracion } from '@/types/database';
import { coincideFormulaConBusqueda } from '@/lib/search-helpers';

export interface FormulaSimulador extends Formula {
  detalles: FormulaDetalle[];
}

interface SimuladorClientProps {
  formulas: FormulaSimulador[];
  materiasPrimas: MateriaPrima[];
  familias: FamiliaOlfativa[];
  idInicial: number | null;
}

export function SimuladorClient({
  formulas,
  materiasPrimas,
  familias,
  idInicial,
}: SimuladorClientProps) {
  const [idSeleccionada, setIdSeleccionada] = useState<number | null>(() => {
    if (formulas.length === 0) return null;
    if (idInicial !== null && formulas.some((f) => f.id === idInicial)) {
      return idInicial;
    }
    return formulas[0].id;
  });
  const [busquedaFormula, setBusquedaFormula] = useState('');

  const mapaMP = useMemo(() => {
    const map = new Map<number, MateriaPrima>();
    for (const mp of materiasPrimas) map.set(mp.id, mp);
    return map;
  }, [materiasPrimas]);

  const mapaFamilias = useMemo(() => {
    const map = new Map<number, string>();
    for (const fam of familias) map.set(fam.id, fam.nombre);
    return map;
  }, [familias]);

  const formulasFiltradas = useMemo(() => {
    if (!busquedaFormula.trim()) return formulas;
    return formulas.filter((f) =>
      coincideFormulaConBusqueda(
        busquedaFormula,
        f,
        mapaMP,
        mapaFamilias.get(f.id_familia)
      )
    );
  }, [formulas, busquedaFormula, mapaMP, mapaFamilias]);

  const formulaActiva = useMemo(() => {
    if (busquedaFormula.trim() && formulasFiltradas.length > 0) {
      return (
        formulasFiltradas.find((f) => f.id === idSeleccionada) ??
        formulasFiltradas[0]
      );
    }
    return formulas.find((f) => f.id === idSeleccionada) ?? formulas[0] ?? null;
  }, [formulas, formulasFiltradas, busquedaFormula, idSeleccionada]);

  // Estado vacío si aún no existen fórmulas
  if (!formulaActiva) {
    return (
      <div className="space-y-6">
        <header>
          <p className="pa-overline">ANÁLISIS SENSORIAL · PIRÁMIDE</p>
          <h1 className="mt-1 font-serif text-3xl font-bold text-pa-text">
            Simulador Olfativo
          </h1>
        </header>

        <div className="pa-card flex flex-col items-center justify-center px-6 py-14 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-pa-gold-container text-pa-gold">
            <FlaskConical className="h-7 w-7" />
          </div>
          <h2 className="mt-4 font-serif text-2xl font-bold text-pa-text">
            Aún no hay fórmulas para simular
          </h2>
          <p className="mt-1.5 max-w-md text-sm text-pa-text-2">
            Creá tu primer perfume o acorde aromático en el módulo de Formulación para
            visualizar su pirámide olfativa en el gráfico radar.
          </p>
          <Link
            href="/formulacion"
            className="pa-btn-primary mt-6 inline-flex items-center gap-2 px-6 py-3 text-sm"
          >
            <FlaskConical className="h-4 w-4" />
            Crear primera fórmula
          </Link>
        </div>
      </div>
    );
  }

  const pctSalida = Number(formulaActiva.pct_notas_salida) || 0;
  const pctCorazon = Number(formulaActiva.pct_notas_corazon) || 0;
  const pctFondo = Number(formulaActiva.pct_notas_fondo) || 0;
  const esAcorde = formulaActiva.tipo === 'ACORDE';
  const familiaNombre = mapaFamilias.get(formulaActiva.id_familia) ?? 'Sin familia';

  // Datos para el RadarChart de 3 ejes
  const maxEje = Math.max(75, Math.ceil(Math.max(pctSalida, pctCorazon, pctFondo) / 10) * 10);
  const radarData = [
    { estrato: 'Salida', descripcion: 'Notas de Salida (Top)', valor: pctSalida },
    { estrato: 'Corazón', descripcion: 'Notas de Corazón (Heart)', valor: pctCorazon },
    { estrato: 'Fondo', descripcion: 'Notas de Fondo (Base)', valor: pctFondo },
  ];

  // Agrupación de ingredientes por estrato
  const detallesSalida = formulaActiva.detalles.filter((d) => d.estrato === 'SALIDA');
  const detallesCorazon = formulaActiva.detalles.filter((d) => d.estrato === 'CORAZON');
  const detallesFondo = formulaActiva.detalles.filter((d) => d.estrato === 'FONDO');
  const totalGramosMezcla = formulaActiva.detalles.reduce(
    (sum, d) => sum + Number(d.gramos),
    0
  );

  // Clasificación comercial de concentración
  const concReal = Number(formulaActiva.concentracion_final) > 0
    ? Number(formulaActiva.concentracion_final)
    : 20;
  const catConc = obtenerCategoriaConcentracion(concReal);

  const bloquesEstrato = [
    {
      id: 'SALIDA',
      titulo: 'Notas de Salida',
      subtitulo: 'Impresión inicial · Alta volatilidad',
      pct: pctSalida,
      items: detallesSalida,
      icon: Sun,
      accentText: 'text-[#FACC15]',
      accentBg: 'bg-[#3A2F14]',
      barColor: 'bg-[#EAB308]',
    },
    {
      id: 'CORAZON',
      titulo: 'Notas de Corazón',
      subtitulo: 'Cuerpo y carácter central',
      pct: pctCorazon,
      items: detallesCorazon,
      icon: Heart,
      accentText: 'text-[#F59E0B]',
      accentBg: 'bg-[#3D2418]',
      barColor: 'bg-[#F59E0B]',
    },
    {
      id: 'FONDO',
      titulo: 'Notas de Fondo',
      subtitulo: 'Estela, fijación y persistencia',
      pct: pctFondo,
      items: detallesFondo,
      icon: Anchor,
      accentText: 'text-[#D99B66]',
      accentBg: 'bg-[#33221C]',
      barColor: 'bg-pa-gold',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Cabecera limpia + botón píldora dorado Editar */}
      <header className="flex items-center justify-between gap-4">
        <div>
          <p className="pa-overline">ANÁLISIS SENSORIAL · PIRÁMIDE</p>
          <h1 className="mt-1 font-serif text-3xl font-bold text-pa-text">
            Simulador Olfativo
          </h1>
        </div>

        <Link
          href={`/formulacion/${formulaActiva.id}/editar`}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-pa-gold bg-pa-gold-container px-4 py-2 text-xs font-bold text-pa-gold-light transition hover:brightness-110"
        >
          <Pencil className="h-3.5 w-3.5 text-pa-gold" />
          Editar
        </Link>
      </header>

      {/* Selector amplio y legible de fórmula / acorde con filtro inteligente */}
      <section className="pa-card space-y-3 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label
            htmlFor="selector-formula-simulador"
            className="block text-xs font-semibold uppercase tracking-wider text-pa-gold-muted"
          >
            Fórmula o Acorde seleccionado
          </label>
          {busquedaFormula.trim() && (
            <span className="text-[11px] font-semibold text-pa-gold-light">
              {formulasFiltradas.length}{' '}
              {formulasFiltradas.length === 1 ? 'coincidencia' : 'coincidencias'}
            </span>
          )}
        </div>

        {/* Buscador liviano por nombre, notas, tags o ingredientes */}
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-pa-gold-muted" />
          <input
            type="search"
            value={busquedaFormula}
            onChange={(e) => setBusquedaFormula(e.target.value)}
            placeholder="Filtrar por nombre, notas, #tags o ingredientes (ej: mar, bergamota)..."
            aria-label="Filtrar fórmulas en el simulador"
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

        {busquedaFormula.trim() && formulasFiltradas.length === 0 ? (
          <p className="rounded-xl border border-pa-border bg-pa-surface-2 px-3.5 py-2.5 text-xs text-pa-text-2">
            Ninguna fórmula coincide con «{busquedaFormula.trim()}». Mostrando la selección
            actual.
          </p>
        ) : null}

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <select
            id="selector-formula-simulador"
            value={formulaActiva.id}
            onChange={(e) => setIdSeleccionada(Number(e.target.value))}
            className="pa-input w-full flex-1 px-4 py-3.5 text-base font-bold"
          >
            {(formulasFiltradas.length > 0 ? formulasFiltradas : formulas).map((f) => {
              const tag = f.tipo === 'ACORDE' ? 'AC' : 'PF';
              const detalle =
                f.tipo === 'ACORDE'
                  ? 'Acorde base 100%'
                  : `${(Number(f.concentracion_final) || 20).toFixed(0)}% conc.`;
              return (
                <option key={f.id} value={f.id}>
                  [{tag}] {f.nombre} · {detalle}
                </option>
              );
            })}
          </select>

          <div className="flex shrink-0 items-center gap-2 text-xs text-pa-text-2">
            <span className="rounded-full border border-pa-border bg-pa-surface-2 px-3 py-1.5 font-semibold">
              {familiaNombre}
            </span>
            <span className="rounded-full border border-pa-border bg-pa-surface-2 px-3 py-1.5 font-semibold text-pa-gold-light">
              {formulaActiva.detalles.length} Insumos · {totalGramosMezcla.toFixed(2)} g
            </span>
          </div>
        </div>
      </section>

      {/* Bloque editorial discreto de notas y palabras clave (si existen) */}
      {((formulaActiva.notas && formulaActiva.notas.trim().length > 0) ||
        (formulaActiva.tags && formulaActiva.tags.length > 0)) && (
        <section className="pa-card space-y-3 p-4 sm:p-5">
          <div className="flex items-center gap-2">
            <BookOpenText className="h-4 w-4 text-pa-gold" />
            <p className="pa-overline">NOTAS DEL PERFUMISTA</p>
          </div>
          {formulaActiva.notas && formulaActiva.notas.trim().length > 0 && (
            <p className="whitespace-pre-line text-sm leading-relaxed text-pa-text-2">
              {formulaActiva.notas.trim()}
            </p>
          )}
          {formulaActiva.tags && formulaActiva.tags.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {formulaActiva.tags.map((tag) => (
                <span
                  key={tag}
                  className="inline-flex items-center rounded-full border border-[#453663] bg-[#2A213D] px-2.5 py-0.5 text-xs font-medium text-[#E5C378]"
                >
                  #{tag}
                </span>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Grid principal: Radar Chart + Métricas y Concentración */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Gráfico Radar Interactivo */}
        <section className="pa-card flex flex-col justify-between p-5 sm:p-6 lg:col-span-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="pa-overline">EQUILIBRIO DE PIRÁMIDE</p>
              <h2 className="mt-0.5 font-serif text-2xl font-bold text-pa-text">
                {capitalizarNombre(formulaActiva.nombre)}
              </h2>
            </div>
            <span className="rounded-full border border-pa-gold-muted/50 bg-pa-gold-container px-3 py-1 text-xs font-bold text-pa-gold-light">
              {esAcorde ? 'Acorde' : 'Perfume'}
            </span>
          </div>

          <div className="my-2 h-72 w-full sm:h-80">
            <ResponsiveContainer width="100%" height="100%">
              <RadarChart cx="50%" cy="54%" outerRadius="74%" data={radarData}>
                <PolarGrid stroke="var(--pa-border)" strokeWidth={1.3} />
                <PolarAngleAxis
                  dataKey="estrato"
                  tick={{
                    fill: 'var(--pa-gold)',
                    fontSize: 13,
                    fontWeight: 700,
                  }}
                />
                <PolarRadiusAxis
                  angle={90}
                  domain={[0, maxEje]}
                  tick={false}
                  axisLine={false}
                />
                <Radar
                  name={formulaActiva.nombre}
                  dataKey="valor"
                  stroke="var(--pa-gold)"
                  strokeWidth={2.5}
                  fill="var(--pa-gold)"
                  fillOpacity={0.32}
                  dot={{ r: 4.5, fill: 'var(--pa-gold-light)', stroke: 'var(--pa-gold)' }}
                  activeDot={{ r: 6.5, fill: 'var(--pa-gold)', stroke: 'var(--pa-text)' }}
                />
                <Tooltip
                  formatter={(value) => [`${Number(value).toFixed(1)}%`, 'Proporción']}
                  labelFormatter={(_, payload) =>
                    payload?.[0]?.payload?.descripcion ?? 'Estrato'
                  }
                  contentStyle={{
                    backgroundColor: 'var(--pa-surface-dialog)',
                    borderColor: 'var(--pa-gold-muted)',
                    borderRadius: '0.875rem',
                    color: 'var(--pa-text)',
                    fontSize: '0.75rem',
                  }}
                  itemStyle={{ color: 'var(--pa-gold-light)', fontWeight: 700 }}
                />
              </RadarChart>
            </ResponsiveContainer>
          </div>

          {/* Resumen numérico rápido de los 3 ejes */}
          <div className="grid grid-cols-3 gap-2.5 border-t border-pa-border pt-4">
            <div className="rounded-xl bg-pa-surface-2 p-3 text-center">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-pa-hint">
                Salida
              </p>
              <p className="mt-0.5 text-lg font-bold text-pa-gold-light">
                {pctSalida.toFixed(1)}%
              </p>
            </div>
            <div className="rounded-xl bg-pa-surface-2 p-3 text-center">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-pa-hint">
                Corazón
              </p>
              <p className="mt-0.5 text-lg font-bold text-pa-gold-light">
                {pctCorazon.toFixed(1)}%
              </p>
            </div>
            <div className="rounded-xl bg-pa-surface-2 p-3 text-center">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-pa-hint">
                Fondo
              </p>
              <p className="mt-0.5 text-lg font-bold text-pa-gold-light">
                {pctFondo.toFixed(1)}%
              </p>
            </div>
          </div>
        </section>

        {/* Columna derecha: Barras por estrato + Desglose de ingredientes */}
        <section className="space-y-4 lg:col-span-6">
          {bloquesEstrato.map((bloque) => {
            const Icon = bloque.icon;
            return (
              <div key={bloque.id} className="pa-card p-4 sm:p-5">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${bloque.accentBg} ${bloque.accentText}`}
                    >
                      <Icon className="h-5 w-5" />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-pa-text">{bloque.titulo}</h3>
                      <p className="text-xs text-pa-text-2">{bloque.subtitulo}</p>
                    </div>
                  </div>
                  <span className="rounded-full bg-pa-gold-container px-3 py-1 text-xs font-bold text-pa-gold-light">
                    {bloque.pct.toFixed(1)}%
                  </span>
                </div>

                {/* Barra de progreso */}
                <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-pa-surface-2">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${bloque.barColor}`}
                    style={{ width: `${Math.min(100, Math.max(0, bloque.pct))}%` }}
                  />
                </div>

                {/* Lista de ingredientes del estrato */}
                {bloque.items.length > 0 ? (
                  <ul className="mt-3.5 divide-y divide-pa-border/60">
                    {bloque.items.map((item) => {
                      const mp = mapaMP.get(item.id_materia_prima);
                      const nomInsumo = mp?.nombre ?? `Insumo #${item.id_materia_prima}`;
                      return (
                        <li
                          key={item.id}
                          className="flex items-center justify-between gap-2 py-2 text-xs first:pt-0 last:pb-0"
                        >
                          <span className="flex min-w-0 items-center gap-2 text-pa-text">
                            <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-pa-gold" />
                            <span className="truncate font-medium">
                              {capitalizarNombre(nomInsumo)}
                            </span>
                          </span>
                          <span className="flex shrink-0 items-center gap-3">
                            <strong className="text-pa-gold-light">
                              {Number(item.gramos).toFixed(1)} g
                            </strong>
                            <span className="w-11 text-right text-pa-hint">
                              {Number(item.porcentaje_total).toFixed(1)}%
                            </span>
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <p className="mt-3 text-xs text-pa-hint">
                    Sin ingredientes asignados en este estrato.
                  </p>
                )}
              </div>
            );
          })}
        </section>
      </div>

      {/* Ficha de Concentración Comercial / Acorde Puro */}
      <section className="pa-card flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-pa-gold-muted/50 bg-pa-gold-container text-pa-gold">
            {esAcorde ? <Sparkles className="h-6 w-6" /> : <Droplets className="h-6 w-6" />}
          </div>
          <div>
            <p className="pa-overline">
              {esAcorde ? 'CONCENTRADO DE SUBMEZCLA' : 'CLASIFICACIÓN COMERCIAL'}
            </p>
            <h3 className="mt-0.5 font-serif text-xl font-bold text-pa-text">
              {esAcorde ? 'Acorde Aromático' : catConc.nombre}
            </h3>
            <p className="mt-0.5 text-xs text-pa-text-2">
              {esAcorde
                ? 'Submezcla concentrada lista para formular perfumes'
                : `${concReal.toFixed(0)}% de esencia · ${catConc.descripcion}`}
            </p>
          </div>
        </div>

        <span className="self-start rounded-full border border-pa-gold bg-pa-gold-container px-4 py-2 text-xs font-bold text-pa-gold-light sm:self-auto">
          {esAcorde ? 'AC · 100%' : `${catConc.codigo} · ${concReal.toFixed(0)}%`}
        </span>
      </section>

      {/* Botón principal inferior: Ir a la Calculadora */}
      <div className="pt-1">
        <Link
          href={`/calculadora?formula=${formulaActiva.id}`}
          className="pa-btn-primary flex w-full items-center justify-center gap-2.5 py-4 text-sm sm:mx-auto sm:max-w-md"
        >
          <Calculator className="h-5 w-5" />
          Ir a la Calculadora
        </Link>
      </div>
    </div>
  );
}
