'use client';

import { useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Check, Plus, Save } from 'lucide-react';
import type { EstratoPiramide, MateriaPrima, TipoMateriaPrima } from '@/types/database';
import {
  FAMILIAS_OLFATIVAS_BASE,
  TIPOS_SOLVENTE_BASE,
  normalizarTexto,
} from '@/types/database';
import {
  actualizarMateriaPrima,
  crearMateriaPrima,
} from '@/app/(app)/inventario/actions';
import { usePerfumArtData } from '@/components/providers/PerfumArtDataProvider';
import { TagInput } from '@/components/ui/TagInput';

interface MateriaPrimaFormProps {
  tipos?: TipoMateriaPrima[];
  materiaInicial?: MateriaPrima;
}

const ESTRATOS: { id: EstratoPiramide; titulo: string; subtitulo: string }[] = [
  { id: 'SALIDA', titulo: 'Salida', subtitulo: 'Notas altas · Volátiles' },
  { id: 'CORAZON', titulo: 'Corazón', subtitulo: 'Notas medias · Cuerpo' },
  { id: 'FONDO', titulo: 'Fondo', subtitulo: 'Notas base · Fijación' },
];

export function MateriaPrimaForm({ tipos: tiposProp, materiaInicial }: MateriaPrimaFormProps = {}) {
  const router = useRouter();
  const { tiposMateriaPrima, refreshData } = usePerfumArtData();
  const tipos = tiposProp ?? tiposMateriaPrima;
  const nombreInputRef = useRef<HTMLInputElement>(null);
  const esEdicion = Boolean(materiaInicial);

  const tipoInicialObj =
    tipos.find((t) => t.id === materiaInicial?.id_tipo) ?? tipos[0];

  const [nombre, setNombre] = useState(materiaInicial?.nombre ?? '');
  const [idTipo, setIdTipo] = useState<number>(tipoInicialObj?.id ?? 1);
  const [purezaStr, setPurezaStr] = useState(
    materiaInicial ? String(Number(materiaInicial.pureza_concentracion)) : '100'
  );
  const [stockStr, setStockStr] = useState(
    materiaInicial ? String(Number(materiaInicial.stock_actual)) : ''
  );
  const [stockMinStr, setStockMinStr] = useState(
    materiaInicial ? String(Number(materiaInicial.stock_minimo)) : ''
  );
  const [loteProveedor, setLoteProveedor] = useState(
    materiaInicial?.numero_lote_proveedor ?? 'LOTE-BOTICARIO'
  );
  const [estrato, setEstrato] = useState<EstratoPiramide>(
    (materiaInicial?.estrato_piramide as EstratoPiramide) || 'SALIDA'
  );
  const [familia, setFamilia] = useState<string>(
    materiaInicial?.familia_olfativa &&
      (FAMILIAS_OLFATIVAS_BASE as readonly string[]).includes(
        materiaInicial.familia_olfativa
      )
      ? materiaInicial.familia_olfativa
      : FAMILIAS_OLFATIVAS_BASE[0]
  );
  const [tipoSolvente, setTipoSolvente] = useState<string>(
    materiaInicial?.familia_olfativa &&
      TIPOS_SOLVENTE_BASE.some((s) => s.nombre === materiaInicial.familia_olfativa)
      ? materiaInicial.familia_olfativa
      : TIPOS_SOLVENTE_BASE[0].nombre
  );
  const [notas, setNotas] = useState<string>(materiaInicial?.notas ?? '');
  const [tags, setTags] = useState<string[]>(materiaInicial?.tags ?? []);

  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mensajeOk, setMensajeOk] = useState<string | null>(null);

  const tipoSeleccionadoNombre =
    tipos.find((t) => t.id === idTipo)?.nombre ?? 'Aceite Esencial';
  const tipoNorm = normalizarTexto(tipoSeleccionadoNombre);

  const requierePiramide =
    tipoNorm.includes('aceite') ||
    tipoNorm.includes('absoluto') ||
    tipoNorm.includes('resinoide') ||
    tipoNorm.includes('extracto') ||
    tipoNorm.includes('fijador') ||
    tipoNorm.includes('acorde') ||
    tipoNorm.includes('sintetico') ||
    tipoNorm.includes('quimico');

  const esSolvente = tipoNorm.includes('solvente') || tipoNorm.includes('alcohol');

  const purezaNum = Number.parseFloat(purezaStr);
  const badgePureza =
    !purezaStr.trim() || !Number.isFinite(purezaNum) || purezaNum >= 99
      ? 'Concentración Pura (100%)'
      : `Predilución al ${purezaNum.toFixed(1)}%`;

  const ejecutarGuardado = async (registrarOtra: boolean) => {
    setError(null);
    setMensajeOk(null);

    if (!nombre.trim()) {
      setError('Ingresá el nombre oficial del insumo.');
      nombreInputRef.current?.focus();
      return;
    }

    const payload = {
      nombre: nombre.trim(),
      id_tipo: idTipo,
      tipo_materia_prima: tipoSeleccionadoNombre,
      pureza_concentracion: purezaStr.trim() ? Number.parseFloat(purezaStr) : 100,
      stock_actual: stockStr.trim() ? Number.parseFloat(stockStr) : 0,
      stock_minimo: stockMinStr.trim() ? Number.parseFloat(stockMinStr) : 0,
      numero_lote_proveedor: loteProveedor.trim() || 'LOTE-BOTICARIO',
      familia_olfativa: requierePiramide ? familia : esSolvente ? tipoSolvente : '',
      estrato_piramide: requierePiramide ? estrato : ('' as const),
      notas: notas.trim() || null,
      tags,
    };

    setGuardando(true);
    const res = esEdicion && materiaInicial
      ? await actualizarMateriaPrima(materiaInicial.id, payload)
      : await crearMateriaPrima(payload);
    setGuardando(false);

    if (!res.ok) {
      setError(res.error ?? 'No se pudo guardar la materia prima.');
      return;
    }

    if (registrarOtra && !esEdicion) {
      setMensajeOk(`✓ "${payload.nombre}" ingresado al boticario (${payload.stock_actual} g).`);
      setNombre('');
      setStockStr('');
      setStockMinStr('');
      setPurezaStr('100');
      setTipoSolvente(TIPOS_SOLVENTE_BASE[0].nombre);
      setEstrato('SALIDA');
      setNotas('');
      setTags([]);
      nombreInputRef.current?.focus();
      void refreshData();
    } else {
      await refreshData();
      router.push('/inventario');
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <header className="flex items-center gap-3">
        <Link
          href="/inventario"
          className="flex h-10 w-10 items-center justify-center rounded-xl border border-pa-border bg-pa-surface text-pa-text-2 transition hover:border-pa-gold hover:text-pa-gold"
          aria-label="Volver al inventario"
        >
          <ArrowLeft className="h-5 w-5" />
        </Link>
        <div>
          <p className="pa-overline">
            {esEdicion ? 'ACTUALIZAR FICHA TÉCNICA' : 'ALTA EN BOTICARIO'}
          </p>
          <h1 className="font-serif text-3xl font-bold text-pa-text">
            {esEdicion ? 'Editar Materia Prima' : 'Nueva Materia Prima'}
          </h1>
        </div>
      </header>

      {error && (
        <div
          role="alert"
          className="rounded-2xl border border-pa-danger-stroke bg-pa-danger-bg px-4 py-3 text-sm font-medium text-pa-danger-text"
        >
          {error}
        </div>
      )}

      {mensajeOk && (
        <div
          role="status"
          className="rounded-2xl border border-pa-success-stroke bg-pa-success-bg px-4 py-3 text-sm font-semibold text-pa-success-text"
        >
          {mensajeOk}
        </div>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          ejecutarGuardado(false);
        }}
        className="space-y-5"
      >
        {/* Identidad y clasificación */}
        <section className="pa-card space-y-4 p-5 sm:p-6">
          <p className="pa-overline">1. IDENTIDAD DEL INSUMO</p>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label
                htmlFor="mp-nombre"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-pa-text-2"
              >
                Nombre oficial del insumo
              </label>
              <input
                ref={nombreInputRef}
                id="mp-nombre"
                type="text"
                required
                value={nombre}
                onChange={(e) => setNombre(e.target.value)}
                placeholder="Ej: Bergamota de Calabria Bio"
                className="pa-input w-full px-4 py-3 text-sm"
              />
            </div>

            <div>
              <label
                htmlFor="mp-tipo"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-pa-text-2"
              >
                Tipo de materia prima
              </label>
              <select
                id="mp-tipo"
                value={idTipo}
                onChange={(e) => setIdTipo(Number(e.target.value))}
                className="pa-input w-full px-4 py-3 text-sm"
              >
                {tipos.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.nombre}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="mp-lote"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-pa-text-2"
              >
                Lote / Batch proveedor
              </label>
              <input
                id="mp-lote"
                type="text"
                value={loteProveedor}
                onChange={(e) => setLoteProveedor(e.target.value)}
                placeholder="Ej: L-1001"
                className="pa-input w-full px-4 py-3 text-sm"
              />
            </div>
          </div>
        </section>

        {/* Sección adaptativa: Pirámide y Familia Olfativa */}
        {requierePiramide && (
          <section className="pa-card space-y-5 p-5 sm:p-6">
            <p className="pa-overline">2. PIRÁMIDE Y CARÁCTER OLFATIVO</p>

            <div>
              <span className="mb-2 block text-xs font-semibold uppercase tracking-wider text-pa-text-2">
                Estrato de la pirámide
              </span>
              <div className="grid grid-cols-3 gap-2.5">
                {ESTRATOS.map((e) => {
                  const activo = estrato === e.id;
                  return (
                    <button
                      key={e.id}
                      type="button"
                      onClick={() => setEstrato(e.id)}
                      className={`rounded-2xl border p-3 text-left transition ${
                        activo
                          ? 'border-pa-gold bg-pa-gold-container text-pa-gold-light'
                          : 'border-pa-border bg-pa-surface-2 text-pa-text-2 hover:border-pa-outline'
                      }`}
                    >
                      <p className="text-sm font-bold">{e.titulo}</p>
                      <p className="mt-0.5 text-[11px] opacity-80">{e.subtitulo}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <span className="mb-2 block text-xs font-semibold uppercase tracking-wider text-pa-text-2">
                Familia olfativa
              </span>
              <div className="flex flex-wrap gap-2">
                {FAMILIAS_OLFATIVAS_BASE.map((fam) => {
                  const activo = familia === fam;
                  return (
                    <button
                      key={fam}
                      type="button"
                      onClick={() => setFamilia(fam)}
                      className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
                        activo
                          ? 'border-pa-gold bg-pa-gold-container text-pa-gold-light'
                          : 'border-pa-border bg-pa-surface-2 text-pa-text-2 hover:text-pa-text'
                      }`}
                    >
                      {activo && <Check className="h-3.5 w-3.5 text-pa-gold" />}
                      {fam}
                    </button>
                  );
                })}
              </div>
            </div>
          </section>
        )}

        {/* Sección adaptativa: Tipo de Solvente */}
        {esSolvente && (
          <section className="pa-card space-y-4 p-5 sm:p-6">
            <p className="pa-overline">2. VEHÍCULO / TIPO DE SOLVENTE</p>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {TIPOS_SOLVENTE_BASE.map((solv) => {
                const activo = tipoSolvente === solv.nombre;
                return (
                  <button
                    key={solv.codigo}
                    type="button"
                    onClick={() => setTipoSolvente(solv.nombre)}
                    className={`flex items-center gap-3 rounded-2xl border p-3.5 text-left transition ${
                      activo
                        ? 'border-pa-gold bg-pa-gold-container text-pa-gold-light'
                        : 'border-pa-border bg-pa-surface-2 text-pa-text-2 hover:border-pa-outline'
                    }`}
                  >
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-pa-surface text-xs font-bold text-pa-gold">
                      {solv.codigo}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold">{solv.nombre}</p>
                      <p className="text-xs opacity-80">{solv.descripcion}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {/* Pureza y Stock en gramos */}
        <section className="pa-card space-y-4 p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="pa-overline">3. CONCENTRACIÓN Y STOCK EN BALANZA</p>
            <span className="rounded-full border border-pa-gold-muted/50 bg-pa-gold-container px-3 py-1 text-xs font-bold text-pa-gold-light">
              {badgePureza}
            </span>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label
                htmlFor="mp-pureza"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-pa-text-2"
              >
                Pureza / Concentración (%)
              </label>
              <input
                id="mp-pureza"
                type="number"
                min="0.1"
                max="100"
                step="0.1"
                value={purezaStr}
                onChange={(e) => {
                  const nuevoValor = e.target.value;
                  setPurezaStr(nuevoValor);
                  if (Number.parseFloat(nuevoValor) === 100) {
                    setTipoSolvente(TIPOS_SOLVENTE_BASE[0].nombre);
                  }
                }}
                placeholder="100"
                className="pa-input w-full px-4 py-3 text-sm font-semibold"
              />
            </div>

            <div>
              <label
                htmlFor="mp-stock"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-pa-text-2"
              >
                Stock actual (g)
              </label>
              <input
                id="mp-stock"
                type="number"
                min="0"
                step="0.1"
                value={stockStr}
                onChange={(e) => setStockStr(e.target.value)}
                placeholder="0.0"
                className="pa-input w-full px-4 py-3 text-sm font-semibold"
              />
            </div>

            <div>
              <label
                htmlFor="mp-stock-min"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-pa-text-2"
              >
                Stock mínimo alerta (g)
              </label>
              <input
                id="mp-stock-min"
                type="number"
                min="0"
                step="0.1"
                value={stockMinStr}
                onChange={(e) => setStockMinStr(e.target.value)}
                placeholder="0.0"
                className="pa-input w-full px-4 py-3 text-sm font-semibold"
              />
            </div>
          </div>
        </section>

        {/* Bitácora olfativa y palabras clave */}
        <section className="pa-card space-y-4 p-5 sm:p-6">
          <div className="flex items-center justify-between gap-2">
            <p className="pa-overline">4. NOTAS OLFATIVAS Y PALABRAS CLAVE</p>
            <span className="text-[11px] font-medium text-pa-hint">Opcional</span>
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <label
                htmlFor="mp-notas"
                className="text-xs font-semibold uppercase tracking-wider text-pa-text-2"
              >
                Notas / Descripción olfativa
              </label>
              <span className="text-[11px] tabular-nums text-pa-hint">
                {notas.length}/1500
              </span>
            </div>
            <textarea
              id="mp-notas"
              rows={3}
              maxLength={1500}
              value={notas}
              onChange={(e) => setNotas(e.target.value)}
              placeholder="Ej: Olor a mar salado y ozónico, muy potente, dosificar por debajo del 1%"
              className="pa-input w-full resize-y px-4 py-3 text-sm leading-relaxed"
            />
          </div>

          <TagInput
            id="mp-tags"
            label="Palabras clave (Tags)"
            value={tags}
            onChange={setTags}
            placeholder="Ej: mar, salado, ozónico, potente"
          />
        </section>

        {/* Botones de acción */}
        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          {!esEdicion && (
            <button
              type="button"
              disabled={guardando}
              onClick={() => ejecutarGuardado(true)}
              className="pa-btn-outline inline-flex items-center justify-center gap-2 px-5 py-3.5 text-sm"
            >
              <Plus className="h-4 w-4" />
              Guardar y registrar otra
            </button>
          )}

          <button
            type="submit"
            disabled={guardando}
            className="pa-btn-primary inline-flex items-center justify-center gap-2 px-6 py-3.5 text-sm"
          >
            <Save className="h-4 w-4" />
            {guardando
              ? 'Guardando...'
              : esEdicion
                ? 'Actualizar Materia Prima'
                : 'Guardar Materia Prima'}
          </button>
        </div>
      </form>
    </div>
  );
}
