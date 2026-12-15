import type { EmailOtpType } from '@supabase/supabase-js';
import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

const ALLOWED_REDIRECT_PREFIXES = [
  '/inventario',
  '/formulacion',
  '/calculadora',
  '/simulador',
  '/lotes',
  '/actualizar-clave',
];

function sanitizarRutaInterna(rawNext: string | null, origin: string): string {
  if (!rawNext) return '/inventario';

  const candidate = rawNext.trim();
  if (
    !candidate.startsWith('/') ||
    candidate.startsWith('//') ||
    candidate.includes('\\') ||
    /[\u0000-\u001f\u007f]/.test(candidate)
  ) {
    return '/inventario';
  }

  try {
    const resolved = new URL(candidate, origin);
    if (resolved.origin !== origin) {
      return '/inventario';
    }

    const isAllowedPath = ALLOWED_REDIRECT_PREFIXES.some(
      (prefix) =>
        resolved.pathname === prefix || resolved.pathname.startsWith(`${prefix}/`)
    );

    if (!isAllowedPath) {
      return '/inventario';
    }

    return `${resolved.pathname}${resolved.search}`;
  } catch {
    return '/inventario';
  }
}

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get('code');
  const tokenHash = searchParams.get('token_hash');
  const type = searchParams.get('type') as EmailOtpType | null;
  const safeNext = sanitizarRutaInterna(searchParams.get('next'), origin);

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      return NextResponse.redirect(`${origin}${safeNext}`);
    }
  }

  if (tokenHash && type) {
    const supabase = await createClient();
    const { error } = await supabase.auth.verifyOtp({
      type,
      token_hash: tokenHash,
    });
    if (!error) {
      return NextResponse.redirect(`${origin}${safeNext}`);
    }
  }

  return NextResponse.redirect(`${origin}/login?error=auth_callback_error`);
}
