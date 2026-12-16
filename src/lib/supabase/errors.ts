export interface SupabaseErrorLike {
  code?: string | null;
  message?: string | null;
}

const ALLOWED_RPC_MESSAGE_PREFIXES = [
  'Stock insuficiente para:',
  'Este lote ya fue embotellado',
  'Este lote fue descartado',
  'Este lote ya se encuentra descartado',
  'El motivo de descarte',
  'Estado inicial de lote inválido',
  'Catálogo incompleto:',
  'Materia prima no encontrada',
  'Fórmula no encontrada',
  'Solvente no encontrado',
  'Lote no encontrado',
  'Transición de estado inválida',
  'La cantidad a reponer debe',
  'Código de lote inválido',
  'Cantidad de unidades inválida',
  'Volumen total inválido',
  'Porcentaje de concentración inválido',
  'Lista de insumos inválida',
  'Todos los insumos deben tener',
  'No autenticado',
];

export function sanitizarErrorSupabase(
  error: SupabaseErrorLike | null | undefined,
  fallback: string,
  overrides?: {
    unique?: string;
    foreignKey?: string;
  }
): string {
  if (!error) return fallback;

  const code = error.code ?? '';
  const msg = (error.message ?? '').trim();

  if (code === '23505') {
    return overrides?.unique ?? 'Ya existe un registro con esos mismos datos.';
  }

  if (code === '23503') {
    return (
      overrides?.foreignKey ??
      'No se puede completar la operación porque el registro está en uso o referencia un elemento inválido.'
    );
  }

  if (code === '42501') {
    return 'No tenés permisos para realizar esta acción.';
  }

  if (code === '22P02' || code === '22003' || code === '23514') {
    return 'Alguno de los valores ingresados no es válido o está fuera del rango permitido.';
  }

  if (msg && ALLOWED_RPC_MESSAGE_PREFIXES.some((prefix) => msg.startsWith(prefix))) {
    if (msg === 'No autenticado') {
      return 'Sesión expirada. Volvé a iniciar sesión.';
    }
    return msg;
  }

  return fallback;
}

export function sanitizarErrorAuth(
  error: { message?: string | null; status?: number } | null | undefined,
  context: 'login' | 'register' | 'recovery' | 'update-password'
): string {
  const raw = (error?.message ?? '').toLowerCase();

  if (raw.includes('rate limit') || raw.includes('too many requests') || error?.status === 429) {
    return 'Demasiados intentos en poco tiempo. Esperá unos minutos antes de volver a intentar.';
  }

  if (context === 'login') {
    if (raw.includes('invalid login credentials')) {
      return 'Email o contraseña incorrectos.';
    }
    if (raw.includes('email not confirmed')) {
      return 'Tu correo aún no fue confirmado. Revisá tu bandeja de entrada.';
    }
    return 'No pudimos iniciar sesión. Verificá tus credenciales e intentá nuevamente.';
  }

  if (context === 'register') {
    if (raw.includes('already registered') || raw.includes('user already exists')) {
      return 'No se pudo completar el registro con ese correo. Probá iniciar sesión o recuperar tu contraseña.';
    }
    if (raw.includes('password')) {
      return 'La contraseña no cumple con los requisitos mínimos de seguridad (al menos 8 caracteres).';
    }
    return 'No pudimos crear tu cuenta en este momento. Intentá nuevamente.';
  }

  if (context === 'recovery') {
    return 'No pudimos procesar la solicitud de recuperación. Intentá nuevamente en unos minutos.';
  }

  // update-password
  if (raw.includes('different from the old password')) {
    return 'La nueva contraseña debe ser diferente a la actual.';
  }
  if (raw.includes('password')) {
    return 'La nueva contraseña no cumple con los requisitos mínimos de seguridad (al menos 8 caracteres).';
  }
  if (raw.includes('session') || raw.includes('expired') || raw.includes('jwt')) {
    return 'Tu sesión expiró. Volvé a ingresar desde el enlace de recuperación o iniciá sesión.';
  }
  return 'No pudimos actualizar tu contraseña. Intentá nuevamente.';
}
