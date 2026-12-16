'use client';

import { useEffect, useId, useState } from 'react';
import type { EstadoLote } from '@/types/database';

interface ProbetaMaceracionProps {
  porcentaje: number;
  estado: EstadoLote;
  className?: string;
}

export function ProbetaMaceracion({
  porcentaje,
  estado,
  className = '',
}: ProbetaMaceracionProps) {
  const uid = useId().replace(/:/g, '');
  const [montado, setMontado] = useState(false);

  useEffect(() => {
    const raf = window.requestAnimationFrame(() => setMontado(true));
    return () => window.cancelAnimationFrame(raf);
  }, []);

  const esDescartado = estado === 'DESCARTADO';
  const pctAcotado = Math.max(0, Math.min(100, Math.round(porcentaje)));
  const esListo =
    !esDescartado &&
    (estado === 'MADURADO' || estado === 'EMBOTELLADO' || pctAcotado >= 100);

  // Piso visual mínimo de 6% cuando está entre 1% y 5% para que se perciba el líquido
  const nivelVisualPct = esDescartado
    ? 14
    : esListo
      ? 100
      : pctAcotado === 0
        ? 0
        : Math.max(6, pctAcotado);

  // Geometría interior de la probeta en viewBox 0 0 52 108
  // Tubo interior: x=10..42 (ancho 32), y=12..98 (alto útil 86, con fondo redondeado r=16)
  const tuboTopY = 14;
  const tuboBottomY = 98;
  const alturaUtil = tuboBottomY - tuboTopY; // 84px

  const nivelAnimadoPct = montado ? nivelVisualPct : 0;
  const alturaLiquido = (alturaUtil * nivelAnimadoPct) / 100;
  const ySuperficie = tuboBottomY - alturaLiquido;

  const gradId = `pa-liq-${uid}`;
  const clipId = `pa-clip-${uid}`;
  const glowId = `pa-glow-${uid}`;

  const colorTexto = esDescartado
    ? 'text-pa-danger-text'
    : esListo
      ? 'text-pa-success-text'
      : 'text-pa-gold-light';

  const colorMenisco = esDescartado
    ? '#F87171'
    : esListo
      ? '#A7F3D0'
      : '#FDE68A';

  const etiquetaAccesible = esDescartado
    ? 'Lote descartado'
    : `Progreso de maceración: ${esListo ? 100 : pctAcotado}%`;

  return (
    <div
      className={`flex shrink-0 flex-col items-center justify-center select-none ${className}`}
      aria-label={etiquetaAccesible}
    >
      <svg
        viewBox="0 0 52 108"
        width="52"
        height="108"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="h-[104px] w-[50px] overflow-visible"
        role="img"
        aria-hidden="true"
      >
        <defs>
          {/* Recorte interno de la probeta con base semicircular */}
          <clipPath id={clipId}>
            <path d="M11 11 H41 V82 A15 15 0 0 1 11 82 Z" />
          </clipPath>

          {/* Gradiente del líquido según estado */}
          <linearGradient id={gradId} x1="26" y1="98" x2="26" y2="12" gradientUnits="userSpaceOnUse">
            {esDescartado ? (
              <>
                <stop offset="0%" stopColor="#7F1D1D" stopOpacity="0.85" />
                <stop offset="100%" stopColor="#F87171" stopOpacity="0.55" />
              </>
            ) : esListo ? (
              <>
                <stop offset="0%" stopColor="#059669" />
                <stop offset="55%" stopColor="#34D399" />
                <stop offset="100%" stopColor="#6EE7B7" />
              </>
            ) : (
              <>
                <stop offset="0%" stopColor="#9A7320" />
                <stop offset="55%" stopColor="#D4AF37" />
                <stop offset="100%" stopColor="#F5D67B" />
              </>
            )}
          </linearGradient>

          {/* Brillo sutil del vidrio */}
          <linearGradient id={glowId} x1="12" y1="12" x2="20" y2="96" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.28" />
            <stop offset="60%" stopColor="#FFFFFF" stopOpacity="0.08" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </linearGradient>
        </defs>

        {/* Fondo interno translúcido del cristal */}
        <path
          d="M10 10 H42 V82 A16 16 0 0 1 10 82 Z"
          fill="currentColor"
          className="text-pa-surface-2/80"
        />

        {/* Líquido animado recortado dentro del vial */}
        <g clipPath={`url(#${clipId})`}>
          <g
            style={{
              transform: `translateY(${ySuperficie - tuboTopY}px)`,
              transition: 'transform 700ms cubic-bezier(0.22, 1, 0.36, 1)',
            }}
            className="motion-reduce:transition-none"
          >
            {/* Cuerpo del líquido */}
            <rect
              x="9"
              y={tuboTopY}
              width="34"
              height={alturaUtil + 16}
              fill={`url(#${gradId})`}
            />

            {/* Menisco luminoso con micro-ondulación */}
            {nivelVisualPct > 0 && (
              <ellipse
                cx="26"
                cy={tuboTopY}
                rx="15.5"
                ry="2.6"
                fill={colorMenisco}
                fillOpacity={esDescartado ? 0.55 : 0.85}
                className="pa-menisco-anim motion-reduce:animate-none"
              />
            )}
          </g>
        </g>

        {/* Reflejo vertical sutil en el lateral izquierdo del cristal */}
        <path
          d="M14.5 16 V79 C14.5 85 17 89.5 20.5 92"
          stroke={`url(#${glowId})`}
          strokeWidth="2.4"
          strokeLinecap="round"
        />

        {/* Rayitas finas de graduación */}
        <g stroke="#453663" strokeOpacity="0.75" strokeWidth="1.1" strokeLinecap="round">
          <line x1="33" y1="28" x2="39.5" y2="28" />
          <line x1="35" y1="45" x2="39.5" y2="45" />
          <line x1="33" y1="62" x2="39.5" y2="62" />
          <line x1="35" y1="79" x2="39.5" y2="79" />
        </g>

        {/* Contorno principal de la probeta + labio superior */}
        <path
          d="M7.5 10 H44.5"
          stroke="#453663"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        <path
          d="M10 10.5 V82 A16 16 0 0 0 42 82 V10.5"
          stroke="#453663"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
      </svg>

      <span
        className={`mt-1.5 font-sans text-lg font-bold leading-none tracking-tight tabular-nums ${colorTexto}`}
      >
        {esDescartado ? '—' : `${esListo ? 100 : pctAcotado}%`}
      </span>
    </div>
  );
}
