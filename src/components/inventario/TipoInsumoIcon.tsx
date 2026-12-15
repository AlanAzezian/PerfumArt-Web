import {
  Anchor,
  Atom,
  Beaker,
  Droplets,
  Flame,
  Flower2,
  Package,
  ShieldCheck,
  Sparkles,
  Wind,
} from 'lucide-react';
import { normalizarTexto } from '@/types/database';

export function TipoInsumoIcon({
  tipo,
  className = 'h-5 w-5',
}: {
  tipo: string | null | undefined;
  className?: string;
}) {
  const t = normalizarTexto(tipo);
  if (t.includes('acorde')) return <Sparkles className={className} />;
  if (t.includes('absoluto')) return <Flower2 className={className} />;
  if (t.includes('resinoide')) return <Flame className={className} />;
  if (t.includes('extracto') || t.includes('co2')) return <Wind className={className} />;
  if (t.includes('sintetico') || t.includes('quimico')) return <Atom className={className} />;
  if (t.includes('solvente') || t.includes('alcohol')) return <Beaker className={className} />;
  if (t.includes('fijador')) return <Anchor className={className} />;
  if (t.includes('antioxidante')) return <ShieldCheck className={className} />;
  if (t.includes('envase')) return <Package className={className} />;
  return <Droplets className={className} />;
}
