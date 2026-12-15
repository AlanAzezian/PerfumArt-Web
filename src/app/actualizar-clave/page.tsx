'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Sparkles,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { useAccessibility } from '@/components/providers/AccessibilityProvider';
import { AccessibilityModal } from '@/components/accessibility/AccessibilityModal';

export default function ActualizarClavePage() {
  const router = useRouter();
  const { abrirModalAccesibilidad } = useAccessibility();

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [verPassword, setVerPassword] = useState(false);
  const [verConfirm, setVerConfirm] = useState(false);

  const [verificandoSesion, setVerificandoSesion] = useState(true);
  const [sesionActiva, setSesionActiva] = useState(false);
  const [userEmail, setUserEmail] = useState<string | null>(null);

  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [actualizada, setActualizada] = useState(false);

  useEffect(() => {
    const supabase = createClient();
    let activo = true;

    const verificar = async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!activo) return;
      if (user) {
        setSesionActiva(true);
        setUserEmail(user.email ?? null);
      }
      setVerificandoSesion(false);
    };

    verificar();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (!activo) return;
      if (
        session?.user &&
        (event === 'PASSWORD_RECOVERY' ||
          event === 'SIGNED_IN' ||
          event === 'INITIAL_SESSION' ||
          event === 'TOKEN_REFRESHED')
      ) {
        setSesionActiva(true);
        setUserEmail(session.user.email ?? null);
        setVerificandoSesion(false);
      }
    });

    return () => {
      activo = false;
      subscription.unsubscribe();
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (password.length < 6) {
      setError('La nueva contraseña debe tener al menos 6 caracteres.');
      return;
    }

    if (password !== confirmPassword) {
      setError('Las contraseñas no coinciden. Verificá ambos campos.');
      return;
    }

    setCargando(true);
    try {
      const supabase = createClient();
      const { error: updateError } = await supabase.auth.updateUser({
        password,
      });

      if (updateError) {
        if (
          updateError.message
            .toLowerCase()
            .includes('different from the old password')
        ) {
          setError('La nueva contraseña debe ser diferente a la actual.');
        } else {
          setError(updateError.message);
        }
        return;
      }

      setActualizada(true);
      window.setTimeout(() => {
        router.push('/inventario');
        router.refresh();
      }, 1500);
    } catch {
      setError('No se pudo conectar con el servidor de autenticación.');
    } finally {
      setCargando(false);
    }
  };

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center bg-pa-bg px-4 py-10">
      {/* Botón de accesibilidad flotante */}
      <button
        type="button"
        onClick={abrirModalAccesibilidad}
        className="fixed right-4 top-4 flex items-center gap-2 rounded-xl border border-pa-border bg-pa-surface px-3 py-2 text-xs font-semibold text-pa-gold transition hover:bg-pa-surface-2"
        aria-label="Opciones de accesibilidad y tema"
      >
        <Eye className="h-4 w-4" />
        <span className="hidden sm:inline">Tema / Accesibilidad</span>
      </button>

      <div className="w-full max-w-md">
        {/* Identidad */}
        <div className="mb-8 text-center">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-3xl border border-pa-gold-muted bg-pa-gold-container text-pa-gold shadow-lg">
            <Sparkles className="h-8 w-8" />
          </div>
          <p className="pa-overline mt-4">SEGURIDAD DE CUENTA</p>
          <h1 className="mt-1 font-serif text-3xl font-bold tracking-wide text-pa-text">
            Actualizar Contraseña
          </h1>
          {userEmail && (
            <p className="mt-2 text-xs font-medium text-pa-text-2">
              Cuenta: <span className="text-pa-gold-light">{userEmail}</span>
            </p>
          )}
        </div>

        <div className="pa-card p-6 sm:p-8 shadow-xl">
          {verificandoSesion ? (
            <div className="flex flex-col items-center justify-center gap-3 py-8">
              <div className="h-8 w-8 animate-spin rounded-full border-2 border-pa-border border-t-pa-gold" />
              <p className="text-xs font-semibold uppercase tracking-widest text-pa-gold-muted">
                Verificando sesión...
              </p>
            </div>
          ) : !sesionActiva ? (
            <div className="space-y-4 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-pa-danger-stroke bg-pa-danger-bg text-pa-danger-text">
                <KeyRound className="h-6 w-6" />
              </div>
              <h2 className="font-serif text-xl font-bold text-pa-text">
                Enlace vencido o sesión no iniciada
              </h2>
              <p className="text-xs leading-relaxed text-pa-text-2">
                Para cambiar tu contraseña necesitás ingresar desde el enlace de recuperación
                enviado a tu correo o iniciar sesión primero.
              </p>
              <Link
                href="/login"
                className="pa-btn-primary inline-flex w-full items-center justify-center gap-2 py-3 text-sm"
              >
                <ArrowLeft className="h-4 w-4" />
                Ir a Iniciar Sesión
              </Link>
            </div>
          ) : actualizada ? (
            <div className="space-y-4 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-pa-success-stroke bg-pa-success-bg text-pa-success-text">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <h2 className="font-serif text-xl font-bold text-pa-text">
                ¡Contraseña actualizada!
              </h2>
              <p className="text-xs leading-relaxed text-pa-text-2">
                Tu nueva clave se guardó correctamente. Redirigiendo al laboratorio...
              </p>
              <Link
                href="/inventario"
                className="pa-btn-primary inline-flex w-full items-center justify-center py-3 text-sm"
              >
                Entrar al Laboratorio
              </Link>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <p className="text-xs leading-relaxed text-pa-text-2">
                Elegí una nueva contraseña segura de al menos 6 caracteres para tu cuenta de
                PerfumArt.
              </p>

              <div>
                <label
                  htmlFor="new-password"
                  className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-pa-text-2"
                >
                  Nueva contraseña
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-pa-gold-muted" />
                  <input
                    id="new-password"
                    type={verPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Mínimo 6 caracteres"
                    className="pa-input w-full py-3 pl-10 pr-11 text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => setVerPassword((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-pa-text-2 hover:text-pa-gold"
                    aria-label={verPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                  >
                    {verPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label
                  htmlFor="confirm-password"
                  className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-pa-text-2"
                >
                  Confirmar contraseña
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-pa-gold-muted" />
                  <input
                    id="confirm-password"
                    type={verConfirm ? 'text' : 'password'}
                    autoComplete="new-password"
                    required
                    minLength={6}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Repetí la nueva contraseña"
                    className="pa-input w-full py-3 pl-10 pr-11 text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => setVerConfirm((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-pa-text-2 hover:text-pa-gold"
                    aria-label={verConfirm ? 'Ocultar confirmación' : 'Mostrar confirmación'}
                  >
                    {verConfirm ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              {error && (
                <div
                  role="alert"
                  className="rounded-xl border border-pa-danger-stroke bg-pa-danger-bg px-4 py-3 text-xs font-medium text-pa-danger-text"
                >
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={cargando}
                className="pa-btn-primary mt-2 w-full py-3.5 text-sm"
              >
                {cargando ? 'Guardando contraseña...' : 'Guardar Nueva Contraseña'}
              </button>

              <div className="pt-2 text-center">
                <Link
                  href="/inventario"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-pa-text-2 transition hover:text-pa-gold"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Volver al laboratorio
                </Link>
              </div>
            </form>
          )}
        </div>
      </div>

      <AccessibilityModal />
    </div>
  );
}
