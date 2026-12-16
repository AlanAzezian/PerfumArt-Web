import type { FormulaDetalle, MateriaPrima } from '@/types/database';

export const MAX_TAGS_PER_ITEM = 15;
export const MAX_TAG_LENGTH = 30;

/**
 * Normaliza un texto para búsqueda insensible a mayúsculas y tildes/diacríticos.
 */
export function normalizarTextoBusqueda(texto: string | null | undefined): string {
  if (!texto) return '';
  return texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

/**
 * Normaliza una palabra clave / tag:
 * quita '#' iniciales, hace trim, minúsculas, colapsa espacios y limita a 30 caracteres.
 */
export function normalizarTag(tag: string): string {
  return tag
    .trim()
    .replace(/^#+/, '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .slice(0, MAX_TAG_LENGTH)
    .trim();
}

/**
 * Normaliza, deduplica y limita un arreglo de tags.
 */
export function normalizarListaTags(
  tags: readonly string[] | null | undefined,
  max: number = MAX_TAGS_PER_ITEM
): string[] {
  if (!Array.isArray(tags) || tags.length === 0) return [];
  const vistos = new Set<string>();
  const resultado: string[] = [];

  for (const raw of tags) {
    if (typeof raw !== 'string') continue;
    const limpio = normalizarTag(raw);
    if (!limpio) continue;
    const clave = normalizarTextoBusqueda(limpio);
    if (vistos.has(clave)) continue;
    vistos.add(clave);
    resultado.push(limpio);
    if (resultado.length >= max) break;
  }

  return resultado;
}

/**
 * Verifica que todas las palabras de `query` aparezcan (sin tildes ni mayúsculas)
 * en al menos uno de los campos provistos.
 */
export function coincideBusqueda(
  query: string,
  campos: Array<string | null | undefined>
): boolean {
  const queryNorm = normalizarTextoBusqueda(query);
  if (!queryNorm) return true;

  const terminos = queryNorm
    .split(/\s+/)
    .map((t) => t.replace(/^#+/, ''))
    .filter(Boolean);

  if (terminos.length === 0) return true;

  const camposNorm = campos
    .filter((c): c is string => typeof c === 'string' && c.length > 0)
    .map((c) => normalizarTextoBusqueda(c));

  if (camposNorm.length === 0) return false;

  return terminos.every((termino) =>
    camposNorm.some((campo) => campo.includes(termino))
  );
}

/**
 * Busca una fórmula por su nombre, notas, tags y también por el nombre,
 * notas, tags o familia olfativa de cualquiera de sus ingredientes.
 */
export function coincideFormulaConBusqueda(
  query: string,
  formula: {
    nombre: string;
    tipo?: string;
    notas?: string | null;
    tags?: string[];
    detalles: Pick<FormulaDetalle, 'id_materia_prima'>[];
  },
  mapaMP: Map<number, MateriaPrima>,
  familiaNombre?: string
): boolean {
  if (!query.trim()) return true;

  const campos: Array<string | null | undefined> = [
    formula.nombre,
    formula.tipo,
    familiaNombre,
    formula.notas,
    ...(formula.tags ?? []),
  ];

  for (const d of formula.detalles) {
    const mp = mapaMP.get(d.id_materia_prima);
    if (!mp) continue;
    campos.push(mp.nombre, mp.familia_olfativa, mp.notas, ...(mp.tags ?? []));
  }

  return coincideBusqueda(query, campos);
}
