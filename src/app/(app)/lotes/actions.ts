'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import type { EstadoLote } from '@/types/database';

export interface AvanzarEstadoResult {
  ok: boolean;
  estado?: EstadoLote;
  acordeIncorporado?: boolean;
  error?: string;
}

export async function certificarAvanceLote(
  idLote: number,
  nuevoEstado: EstadoLote
): Promise<AvanzarEstadoResult> {
  const supabase = await createClient();

  const { data, error } = await supabase.rpc('avanzar_estado_lote', {
    p_id_lote: idLote,
    p_nuevo_estado: nuevoEstado,
  });

  if (error) {
    return { ok: false, error: error.message };
  }

  const parsed = data as {
    ok?: boolean;
    estado?: EstadoLote;
    acorde_incorporado?: boolean;
  } | null;

  revalidatePath('/lotes');
  revalidatePath(`/lotes/${idLote}`);
  revalidatePath('/inventario');
  revalidatePath('/formulacion');

  return {
    ok: true,
    estado: parsed?.estado ?? nuevoEstado,
    acordeIncorporado: Boolean(parsed?.acorde_incorporado),
  };
}
