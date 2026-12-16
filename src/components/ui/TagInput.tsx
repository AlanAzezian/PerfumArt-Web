'use client';

import { useMemo, useState } from 'react';
import { Hash, Plus, X } from 'lucide-react';
import {
  MAX_TAG_LENGTH,
  MAX_TAGS_PER_ITEM,
  normalizarTag,
  normalizarTextoBusqueda,
} from '@/lib/search-helpers';
import { usePerfumArtData } from '@/components/providers/PerfumArtDataProvider';

interface TagInputProps {
  value: string[];
  onChange: (next: string[]) => void;
  maxTags?: number;
  disabled?: boolean;
  placeholder?: string;
  id?: string;
  label?: string;
  sugerenciasExtra?: string[];
}

export function TagInput({
  value,
  onChange,
  maxTags = MAX_TAGS_PER_ITEM,
  disabled = false,
  placeholder = 'Ej: mar, fresco, verano (Enter o coma)',
  id = 'tag-input',
  label,
  sugerenciasExtra,
}: TagInputProps) {
  const { materiasPrimas, formulas, lotes } = usePerfumArtData();
  const [inputValue, setInputValue] = useState('');
  const [enfocado, setEnfocado] = useState(false);

  const tagsSeleccionadosNorm = useMemo(
    () => new Set(value.map((t) => normalizarTextoBusqueda(t))),
    [value]
  );

  // Recolectar todos los tags que el usuario ya creó en su cuenta
  const universoTagsUsuario = useMemo(() => {
    const mapa = new Map<string, string>();
    const registrar = (lista?: string[]) => {
      if (!Array.isArray(lista)) return;
      for (const raw of lista) {
        const limpio = normalizarTag(raw);
        if (!limpio) continue;
        const key = normalizarTextoBusqueda(limpio);
        if (!mapa.has(key)) mapa.set(key, limpio);
      }
    };

    for (const mp of materiasPrimas) registrar(mp.tags);
    for (const f of formulas) registrar(f.tags);
    for (const l of lotes) registrar(l.tags);
    registrar(sugerenciasExtra);

    return Array.from(mapa.values()).sort((a, b) => a.localeCompare(b, 'es'));
  }, [materiasPrimas, formulas, lotes, sugerenciasExtra]);

  const sugerenciasFiltradas = useMemo(() => {
    if (value.length >= maxTags) return [];
    const q = normalizarTextoBusqueda(inputValue.replace(/^#+/, ''));
    return universoTagsUsuario
      .filter((tag) => {
        const key = normalizarTextoBusqueda(tag);
        if (tagsSeleccionadosNorm.has(key)) return false;
        if (!q) return true;
        return key.includes(q);
      })
      .slice(0, 8);
  }, [universoTagsUsuario, tagsSeleccionadosNorm, inputValue, value.length, maxTags]);

  const agregarTag = (raw: string) => {
    if (disabled || value.length >= maxTags) return;
    const partes = raw.split(',');
    const siguientes = [...value];
    const vistos = new Set(value.map((t) => normalizarTextoBusqueda(t)));

    for (const parte of partes) {
      if (siguientes.length >= maxTags) break;
      const limpio = normalizarTag(parte);
      if (!limpio) continue;
      const key = normalizarTextoBusqueda(limpio);
      if (vistos.has(key)) continue;
      vistos.add(key);
      siguientes.push(limpio);
    }

    if (siguientes.length !== value.length) {
      onChange(siguientes);
    }
    setInputValue('');
  };

  const quitarTag = (tagAQuitar: string) => {
    if (disabled) return;
    const keyQuitar = normalizarTextoBusqueda(tagAQuitar);
    onChange(value.filter((t) => normalizarTextoBusqueda(t) !== keyQuitar));
  };

  const limiteAlcanzado = value.length >= maxTags;

  return (
    <div className="space-y-2.5">
      {label && (
        <div className="flex items-center justify-between gap-2">
          <label
            htmlFor={id}
            className="text-xs font-semibold uppercase tracking-wider text-pa-text-2"
          >
            {label}
          </label>
          <span className="text-[11px] tabular-nums text-pa-hint">
            {value.length}/{maxTags}
          </span>
        </div>
      )}

      {/* Chips seleccionados */}
      {value.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {value.map((tag) => (
            <span
              key={tag}
              className="inline-flex items-center gap-1 rounded-full border border-[#453663] bg-[#2A213D] px-2.5 py-1 text-xs font-medium text-[#E5C378]"
            >
              <span className="opacity-70">#</span>
              <span>{tag}</span>
              {!disabled && (
                <button
                  type="button"
                  onClick={() => quitarTag(tag)}
                  className="ml-0.5 rounded-full p-0.5 text-[#A99EB8] transition hover:bg-[#3A2D54] hover:text-white"
                  aria-label={`Quitar palabra clave ${tag}`}
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </span>
          ))}
        </div>
      )}

      {/* Input + botón agregar */}
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <Hash className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-pa-gold-muted" />
          <input
            id={id}
            type="text"
            value={inputValue}
            disabled={disabled || limiteAlcanzado}
            maxLength={MAX_TAG_LENGTH + 2}
            onFocus={() => setEnfocado(true)}
            onBlur={() => {
              window.setTimeout(() => setEnfocado(false), 150);
            }}
            onChange={(e) => {
              const val = e.target.value;
              if (val.includes(',')) {
                agregarTag(val);
              } else {
                setInputValue(val);
              }
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ',') {
                e.preventDefault();
                if (inputValue.trim()) {
                  agregarTag(inputValue);
                }
              } else if (e.key === 'Backspace' && !inputValue && value.length > 0) {
                quitarTag(value[value.length - 1]);
              }
            }}
            placeholder={
              limiteAlcanzado ? `Máximo de ${maxTags} palabras clave alcanzado` : placeholder
            }
            className="pa-input w-full py-2.5 pl-8 pr-3 text-xs sm:text-sm"
          />
        </div>

        <button
          type="button"
          disabled={disabled || limiteAlcanzado || !normalizarTag(inputValue)}
          onClick={() => agregarTag(inputValue)}
          className="pa-btn-outline inline-flex h-[40px] shrink-0 items-center justify-center gap-1 px-3.5 text-xs font-bold disabled:opacity-40"
          aria-label="Agregar palabra clave"
        >
          <Plus className="h-3.5 w-3.5 text-pa-gold" />
          Añadir
        </button>
      </div>

      {/* Sugerencias clickeables del propio vocabulario del perfumista */}
      {(enfocado || inputValue.trim().length > 0) &&
        sugerenciasFiltradas.length > 0 &&
        !disabled && (
          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-pa-hint">
              Tus palabras clave:
            </span>
            {sugerenciasFiltradas.map((sug) => (
              <button
                key={sug}
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => agregarTag(sug)}
                className="inline-flex items-center gap-0.5 rounded-full border border-[#453663]/80 bg-[#2A213D]/70 px-2.5 py-0.5 text-[11px] font-medium text-[#C4B8D9] transition hover:border-pa-gold-muted hover:text-[#E5C378]"
              >
                <span className="opacity-70">+</span>#{sug}
              </button>
            ))}
          </div>
        )}
    </div>
  );
}
