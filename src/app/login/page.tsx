'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Eye, EyeOff, Lock, Mail, Sparkles } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { useAccessibility } from '@/components/providers/AccessibilityProvider';
import { AccessibilityModal } from '@/components/accessibility/AccessibilityModal';

export default function LoginPage() {
  const router = useRouter();
  const { abrirModalAccesibilidad } = useAccessibility();

  const [modo, setModo] = useState<'login' | 'register' | 'recovery'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [verPassword, setVerPassword] = useState(false);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mensajeOk, setMensajeOk] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setMensajeOk(null);

    const emailLimpio = email.trim();
    if (modo === 'recovery') {
      if (!emailLimpio) {
        setError('Ingresá tu correo electrónico para recibir el enlace de recuperación.');
        return;
      }

      setCargando(true);
      try {
        const supabase = createClient();
        const { error: resetError } = await supabase.auth.resetPasswordForEmail(
          emailLimpio,
          {
            redirectTo: `${window.location.origin}/auth/callback?next=/actualizar-clave`,
          }
        );

        if (resetError) {
          setError(resetError.message);
          return;
        }

        setMensajeOk(
          'Te enviamos un enlace para restablecer tu contraseña. Revisá tu bandeja de entrada (y la carpeta de spam).'
        );
      } catch {
        setError('No se pudo conectar con el servidor de autenticación.');
      } finally {
        setCargando(false);
      }
      return;
    }

    if (!emailLimpio || !password) {
      setError('Completá tu email y contraseña para continuar.');
      return;
    }
    if (modo === 'register' && password.length < 6) {
      setError('La contraseña debe tener al menos 6 caracteres.');
      return;
    }

    setCargando(true);
    try {
      const supabase = createClient();

      if (modo === 'login') {
        const { error: signInError } = await supabase.auth.signInWithPassword({
          email: emailLimpio,
          password,
        });

        if (signInError) {
          if (signInError.message.toLowerCase().includes('invalid login credentials')) {
            setError('Email o contraseña incorrectos.');
          } else if (signInError.message.toLowerCase().includes('email not confirmed')) {
            setError('Tu correo aún no fue confirmado. Revisá tu bandeja de entrada.');
          } else {
            setError(signInError.message);
          }
          return;
        }

        router.push('/inventario');
        router.refresh();
      } else {
        const { data, error: signUpError } = await supabase.auth.signUp({
          email: emailLimpio,
          password,
          options: {
            emailRedirectTo: `${window.location.origin}/auth/callback`,
          },
        });

        if (signUpError) {
          setError(signUpError.message);
          return;
        }

        if (data.session) {
          router.push('/inventario');
          router.refresh();
        } else {
          setMensajeOk(
            '¡Cuenta creada! Revisá tu correo para confirmar el acceso y luego iniciá sesión.'
          );
          setModo('login');
        }
      }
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
          <p className="pa-overline mt-4">ATELIER DE ALTA PERFUMERÍA</p>
          <h1 className="mt-1 font-serif text-4xl font-bold tracking-wide text-pa-text">
            PerfumArt
          </h1>
          <p className="mt-2 text-sm text-pa-text-2">
            Boticario, formulación de acordes, simulador olfativo y control de lotes en la nube.
          </p>
        </div>

        {/* Tarjeta de acceso */}
        <div className="pa-card p-6 sm:p-8 shadow-xl">
          {modo === 'recovery' ? (
            <div className="mb-6">
              <button
                type="button"
                onClick={() => {
                  setModo('login');
                  setError(null);
                  setMensajeOk(null);
                }}
                className="mb-3 inline-flex items-center gap-1.5 text-xs font-semibold text-pa-gold transition hover:underline"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Volver a iniciar sesión
              </button>
              <h2 className="font-serif text-2xl font-bold text-pa-text">
                Recuperar contraseña
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-pa-text-2">
                Ingresá tu correo electrónico y te enviaremos un enlace seguro para definir una
                nueva contraseña.
              </p>
            </div>
          ) : (
            /* Selector Login / Registro */
            <div className="mb-6 grid grid-cols-2 gap-2 rounded-2xl border border-pa-border bg-pa-surface-2 p-1">
              <button
                type="button"
                onClick={() => {
                  setModo('login');
                  setError(null);
                }}
                className={`rounded-xl py-2.5 text-sm font-semibold transition ${
                  modo === 'login'
                    ? 'bg-pa-gold-container text-pa-gold-light'
                    : 'text-pa-text-2 hover:text-pa-text'
                }`}
              >
                Iniciar sesión
              </button>
              <button
                type="button"
                onClick={() => {
                  setModo('register');
                  setError(null);
                }}
                className={`rounded-xl py-2.5 text-sm font-semibold transition ${
                  modo === 'register'
                    ? 'bg-pa-gold-container text-pa-gold-light'
                    : 'text-pa-text-2 hover:text-pa-text'
                }`}
              >
                Crear cuenta
              </button>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="email"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-pa-text-2"
              >
                Correo electrónico
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-pa-gold-muted" />
                <input
                  id="email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="perfumista@taller.com"
                  className="pa-input w-full py-3 pl-10 pr-4 text-sm"
                />
              </div>
            </div>

            {modo !== 'recovery' && (
              <div>
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <label
                    htmlFor="password"
                    className="block text-xs font-semibold uppercase tracking-wider text-pa-text-2"
                  >
                    Contraseña
                  </label>
                  {modo === 'login' && (
                    <button
                      type="button"
                      onClick={() => {
                        setModo('recovery');
                        setError(null);
                        setMensajeOk(null);
                      }}
                      className="text-xs font-semibold text-pa-gold transition hover:underline"
                    >
                      ¿Olvidaste tu contraseña?
                    </button>
                  )}
                </div>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-pa-gold-muted" />
                  <input
                    id="password"
                    type={verPassword ? 'text' : 'password'}
                    autoComplete={modo === 'login' ? 'current-password' : 'new-password'}
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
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
            )}

            {error && (
              <div
                role="alert"
                className="rounded-xl border border-pa-danger-stroke bg-pa-danger-bg px-4 py-3 text-xs font-medium text-pa-danger-text"
              >
                {error}
              </div>
            )}

            {mensajeOk && (
              <div
                role="status"
                className="rounded-xl border border-pa-success-stroke bg-pa-success-bg px-4 py-3 text-xs font-medium text-pa-success-text"
              >
                {mensajeOk}
              </div>
            )}

            <button
              type="submit"
              disabled={cargando}
              className="pa-btn-primary mt-2 w-full py-3.5 text-sm"
            >
              {cargando
                ? modo === 'recovery'
                  ? 'Enviando enlace...'
                  : 'Conectando con el laboratorio...'
                : modo === 'recovery'
                  ? 'Enviar enlace de recuperación'
                  : modo === 'login'
                    ? 'Ingresar al Laboratorio'
                    : 'Crear Cuenta de Perfumista'}
            </button>
          </form>

          {modo === 'register' && (
            <p className="mt-4 text-center text-xs text-pa-text-2">
              Al crear tu cuenta, tu boticario se inicializará automáticamente con las 19 materias
              primas base de PerfumArt.
            </p>
          )}
        </div>
      </div>

      <AccessibilityModal />
    </div>
  );
}
