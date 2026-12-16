export type EstratoPiramide = 'SALIDA' | 'CORAZON' | 'FONDO';
export type EstratoOpcional = '' | EstratoPiramide;
export type TipoFormulacion = 'PERFUME' | 'ACORDE';
export type EstadoLote = 'MACERACION' | 'MADURADO' | 'EMBOTELLADO' | 'DESCARTADO';
export type EscalaTipografica = 1 | 1.15 | 1.3;

export interface PerfilUsuario {
  id: string;
  email: string | null;
  rol: string;
  modo_claro: boolean;
  alto_contraste: boolean;
  escala_tipografica: EscalaTipografica;
  created_at: string;
  updated_at: string;
}

export interface TipoMateriaPrima {
  id: number;
  nombre: string;
}

export interface FamiliaOlfativa {
  id: number;
  nombre: string;
  descripcion: string;
}

export interface ConcentracionComercial {
  id: number;
  nombre: string;
  codigo: 'EdC' | 'EdT' | 'EdP' | 'Parfum';
  porcentaje_min: number;
  porcentaje_max: number;
  porcentaje_sugerido: number;
}

export interface MateriaPrima {
  id: number;
  user_id: string;
  nombre: string;
  id_tipo: number;
  pureza_concentracion: number;
  unidad_medida: string;
  stock_actual: number;
  stock_minimo: number;
  numero_lote_proveedor: string | null;
  tipo_materia_prima: string;
  familia_olfativa: string;
  estrato_piramide: EstratoOpcional;
  notas?: string | null;
  tags?: string[];
  created_at: string;
  updated_at: string;
}

export interface Formula {
  id: number;
  user_id: string;
  nombre: string;
  tipo: TipoFormulacion;
  id_familia: number;
  pct_notas_salida: number;
  pct_notas_corazon: number;
  pct_notas_fondo: number;
  concentracion_final: number;
  notas?: string | null;
  tags?: string[];
  fecha_creacion: string;
  updated_at: string;
  familia?: FamiliaOlfativa;
}

export interface FormulaDetalle {
  id: number;
  id_formula: number;
  id_materia_prima: number;
  estrato: EstratoPiramide;
  gramos: number;
  porcentaje_en_estrato: number;
  porcentaje_total: number;
  materia_prima?: Pick<MateriaPrima, 'id' | 'nombre' | 'pureza_concentracion' | 'stock_actual' | 'tipo_materia_prima'>;
}

export interface FormulaCompleta extends Formula {
  detalles: FormulaDetalle[];
}

export interface LoteProduccion {
  id: number;
  user_id: string;
  codigo_lote: string;
  id_formula: number;
  es_acorde: boolean;
  concentracion_pct: number;
  id_solvente: number | null;
  unidades_producidas: number;
  volumen_total_ml: number;
  estado: EstadoLote;
  motivo_descarte?: string | null;
  notas?: string | null;
  tags?: string[];
  fecha_elaboracion: string;
  updated_at: string;
  formula?: Pick<
    Formula,
    | 'id'
    | 'nombre'
    | 'tipo'
    | 'pct_notas_salida'
    | 'pct_notas_corazon'
    | 'pct_notas_fondo'
    | 'concentracion_final'
    | 'notas'
    | 'tags'
  >;
  solvente?: Pick<MateriaPrima, 'id' | 'nombre'> | null;
}

export interface LoteDetalleInsumo {
  id: number;
  id_lote: number;
  id_materia_prima: number;
  cantidad_descontada: number;
  unidad_medida: string;
  materia_prima?: Pick<MateriaPrima, 'id' | 'nombre' | 'numero_lote_proveedor'>;
}

export interface InsumoADescontarPayload {
  id_materia_prima: number;
  cantidad_requerida: number;
  unidad_medida: string;
}

// ============================================================================
// CONSTANTES FÍSICAS Y DE CATÁLOGO (migradas 1:1 desde PerfumArt Android)
// ============================================================================

export const DENSIDAD_ESENCIA = 0.872;
export const DENSIDAD_ALCOHOL = 0.810;
export const DENSIDAD_SOLVENTE_SIN_ALCOHOL = 0.940;

export const TIPOS_MATERIA_PRIMA_BASE = [
  'Aceite Esencial',
  'Absoluto',
  'Resinoide',
  'Extracto CO2',
  'Sintético / Químico',
  'Solvente',
  'Fijador',
  'Antioxidante',
  'Envase',
  'Acorde',
] as const;

export const CATEGORIAS_FILTRO_INVENTARIO = [
  'Todos',
  'Cítricos',
  'Florales',
  'Maderas',
  'Aromáticos',
  'Frutales',
  'Animálicos',
  'Fenólicos',
  'Especias',
  'Aldehídos',
  'Almizcles',
  'Resinas',
  'Bálsamos',
  'Ámbares',
  'Sintéticos',
  'Solventes',
  'Antioxidantes',
] as const;

export const FAMILIAS_OLFATIVAS_BASE = [
  'Cítricos',
  'Florales',
  'Maderas',
  'Aromáticos',
  'Frutales',
  'Animálicos',
  'Fenólicos',
  'Especias',
  'Aldehídos',
  'Almizcles',
  'Resinas',
  'Bálsamos',
  'Ámbares',
] as const;

export const TIPOS_SOLVENTE_BASE = [
  { codigo: 'PU', nombre: 'Puro (Sin solvente)', descripcion: 'Material 100% puro sin dilución' },
  { codigo: 'AL', nombre: 'Alcohol de Cereal 96°', descripcion: 'Vehículo base' },
  { codigo: 'TC', nombre: 'TEC (Triethyl Citrate)', descripcion: 'Fijador / solvente' },
  { codigo: 'DP', nombre: 'DPG (Dipropylene Glycol)', descripcion: 'Diluyente neutro' },
  { codigo: 'IP', nombre: 'IPM (Isopropyl Myristate)', descripcion: 'Base oleosa' },
  { codigo: 'BB', nombre: 'Benzyl Benzoate', descripcion: 'Solvente pesado' },
] as const;

export const CONCENTRACION_PRESETS = [
  {
    codigo: 'EdC',
    nombre: 'Eau de Cologne',
    rango: '2–5%',
    pct: 5,
    descripcion: 'Frescura ligera (2–3 h)',
  },
  {
    codigo: 'EdT',
    nombre: 'Eau de Toilette',
    rango: '6–15%',
    pct: 12,
    descripcion: 'Estela moderada (4–6 h)',
  },
  {
    codigo: 'EdP',
    nombre: 'Eau de Parfum',
    rango: '16–22%',
    pct: 20,
    descripcion: 'Fijación prolongada (6–8 h)',
  },
  {
    codigo: 'Parfum',
    nombre: 'Extrait de Parfum',
    rango: '23–40%',
    pct: 30,
    descripcion: 'Máxima intensidad (+10 h)',
  },
] as const;

// ============================================================================
// UTILIDADES DE DOMINIO
// ============================================================================

export function normalizarTexto(texto: string | null | undefined): string {
  if (!texto) return '';
  return texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function capitalizarNombre(texto: string | null | undefined): string {
  if (!texto) return '';
  return texto
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((p) => p.charAt(0).toUpperCase() + p.slice(1))
    .join(' ');
}

export function estaEnStockBajo(mp: Pick<MateriaPrima, 'stock_actual' | 'stock_minimo'>): boolean {
  return Number(mp.stock_actual) <= Number(mp.stock_minimo);
}

export function esSolventeAlcoholico(nombre: string | null | undefined): boolean {
  const n = normalizarTexto(nombre);
  if (!n) return true;
  return n.includes('alcohol') || n.includes('etanol') || n.includes('cereal');
}

export function obtenerCategoriaConcentracion(pct: number) {
  if (pct <= 6) return CONCENTRACION_PRESETS[0];
  if (pct <= 15) return CONCENTRACION_PRESETS[1];
  if (pct <= 22) return CONCENTRACION_PRESETS[2];
  return CONCENTRACION_PRESETS[3];
}

export function calcularDiaMaceracion(fechaInicioIso: string, diasTotales: number): number {
  const inicio = new Date(fechaInicioIso).getTime();
  if (Number.isNaN(inicio)) return 1;
  const diffMs = Math.max(0, Date.now() - inicio);
  const diasTranscurridos = Math.floor(diffMs / (1000 * 60 * 60 * 24));
  return Math.min(diasTotales, diasTranscurridos + 1);
}

export function agruparFormulasConDetalles(
  formulas: Formula[],
  detalles: FormulaDetalle[]
): FormulaCompleta[] {
  const detallesPorFormula = new Map<number, FormulaDetalle[]>();
  for (const d of detalles) {
    const arr = detallesPorFormula.get(d.id_formula) ?? [];
    arr.push(d);
    detallesPorFormula.set(d.id_formula, arr);
  }
  return formulas.map((f) => ({
    ...f,
    detalles: detallesPorFormula.get(f.id) ?? [],
  }));
}
