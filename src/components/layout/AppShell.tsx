'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Beaker,
  Calculator,
  Eye,
  FlaskConical,
  KeyRound,
  Layers,
  LogOut,
  Package,
  Radar,
  Sparkles,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { useAccessibility } from '@/components/providers/AccessibilityProvider';
import { AccessibilityModal } from '@/components/accessibility/AccessibilityModal';

interface AppShellProps {
  userEmail: string | null;
  children: React.ReactNode;
}

const NAV_ITEMS = [
  { href: '/simulador', label: 'Simulador', icon: Radar },
  { href: '/formulacion', label: 'Fórmulas', icon: FlaskConical },
  { href: '/inventario', label: 'Inventario', icon: Package },
  { href: '/calculadora', label: 'Calculadora', icon: Calculator },
];

const DESKTOP_EXTRA_ITEMS = [
  { href: '/lotes', label: 'Lotes y Maceración', icon: Layers },
];

export function AppShell({ userEmail, children }: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { abrirModalAccesibilidad } = useAccessibility();

  const handleLogout = async () => {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push('/login');
    router.refresh();
  };

  return (
    <div className="flex min-h-screen overflow-x-clip bg-pa-bg text-pa-text">
      {/* Sidebar Desktop */}
      <aside className="hidden md:flex md:w-68 md:flex-col md:fixed md:inset-y-0 border-r border-pa-border bg-pa-surface">
        <div className="flex h-full flex-col justify-between p-5">
          <div>
            {/* Brand */}
            <Link href="/inventario" prefetch={true} className="flex items-center gap-3 px-2 py-1">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-pa-gold-muted bg-pa-gold-container text-pa-gold">
                <Sparkles className="h-5 w-5" />
              </div>
              <div>
                <span className="font-serif text-2xl font-bold tracking-wide text-pa-text">
                  PerfumArt
                </span>
                <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-pa-gold-muted">
                  Atelier Olfativo
                </p>
              </div>
            </Link>

            {/* Primary Navigation */}
            <nav className="mt-8 space-y-1.5" aria-label="Navegación principal">
              <p className="pa-overline px-3 pb-1">Laboratorio</p>
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active =
                  pathname === item.href || pathname.startsWith(`${item.href}/`);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    prefetch={true}
                    className={`flex items-center gap-3 rounded-2xl px-3.5 py-3 text-sm font-semibold transition ${
                      active
                        ? 'border border-pa-gold-muted/60 bg-pa-gold-container text-pa-gold-light'
                        : 'text-pa-text-2 hover:bg-pa-surface-2 hover:text-pa-text'
                    }`}
                  >
                    <Icon
                      className={`h-5 w-5 ${active ? 'text-pa-gold' : 'text-pa-text-2'}`}
                    />
                    <span>{item.label}</span>
                  </Link>
                );
              })}

              <div className="pt-4">
                <p className="pa-overline px-3 pb-1">Producción</p>
                {DESKTOP_EXTRA_ITEMS.map((item) => {
                  const Icon = item.icon;
                  const active =
                    pathname === item.href || pathname.startsWith(`${item.href}/`);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      prefetch={true}
                      className={`flex items-center gap-3 rounded-2xl px-3.5 py-3 text-sm font-semibold transition ${
                        active
                          ? 'border border-pa-gold-muted/60 bg-pa-gold-container text-pa-gold-light'
                          : 'text-pa-text-2 hover:bg-pa-surface-2 hover:text-pa-text'
                      }`}
                    >
                      <Icon
                        className={`h-5 w-5 ${active ? 'text-pa-gold' : 'text-pa-text-2'}`}
                      />
                      <span>{item.label}</span>
                    </Link>
                  );
                })}
              </div>
            </nav>
          </div>

          {/* Bottom User & Accessibility controls */}
          <div className="space-y-2 border-t border-pa-border pt-4">
            <button
              type="button"
              onClick={abrirModalAccesibilidad}
              className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-pa-text-2 transition hover:bg-pa-surface-2 hover:text-pa-text"
            >
              <Eye className="h-4 w-4 text-pa-gold" />
              <span>Accesibilidad y Tema</span>
            </button>

            <div className="rounded-2xl border border-pa-border bg-pa-surface-2 p-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-pa-gold-container text-pa-gold">
                  <Beaker className="h-4 w-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-semibold text-pa-text">
                    {userEmail ?? 'Perfumista'}
                  </p>
                  <p className="text-[10px] uppercase tracking-wider text-pa-gold-muted">
                    Sesión activa
                  </p>
                </div>
              </div>
              <div className="mt-3 space-y-1.5">
                <Link
                  href="/actualizar-clave"
                  className="flex w-full items-center justify-center gap-2 rounded-xl border border-pa-border bg-pa-surface py-2 text-xs font-semibold text-pa-text-2 transition hover:border-pa-gold-muted hover:text-pa-gold"
                >
                  <KeyRound className="h-3.5 w-3.5" />
                  Cambiar contraseña
                </Link>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="flex w-full items-center justify-center gap-2 rounded-xl border border-pa-border bg-pa-surface py-2 text-xs font-semibold text-pa-text-2 transition hover:border-pa-danger-stroke hover:text-pa-danger-text"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Cerrar sesión
                </button>
              </div>
            </div>
          </div>
        </div>
      </aside>

      {/* Main content area */}
      <div className="flex min-w-0 flex-1 flex-col md:pl-68">
        {/* Top Bar Mobile */}
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-pa-border bg-pa-bg/95 px-4 py-3 backdrop-blur-md md:hidden">
          <Link href="/inventario" prefetch={true} className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-pa-gold-muted bg-pa-gold-container text-pa-gold">
              <Sparkles className="h-4 w-4" />
            </div>
            <span className="font-serif text-xl font-bold text-pa-text">PerfumArt</span>
          </Link>

          <div className="flex items-center gap-2">
            <Link
              href="/lotes"
              prefetch={true}
              className={`rounded-xl border px-2.5 py-2 text-xs font-semibold transition ${
                pathname.startsWith('/lotes')
                  ? 'border-pa-gold bg-pa-gold-container text-pa-gold-light'
                  : 'border-pa-border bg-pa-surface text-pa-text-2'
              }`}
              aria-label="Ver lotes de producción"
            >
              <Layers className="h-4 w-4" />
            </Link>
            <button
              type="button"
              onClick={abrirModalAccesibilidad}
              className="rounded-xl border border-pa-border bg-pa-surface p-2 text-pa-gold transition hover:bg-pa-surface-2"
              aria-label="Accesibilidad y tema"
            >
              <Eye className="h-4 w-4" />
            </button>
            <Link
              href="/actualizar-clave"
              className="rounded-xl border border-pa-border bg-pa-surface p-2 text-pa-text-2 transition hover:border-pa-gold-muted hover:text-pa-gold"
              title="Cambiar contraseña"
              aria-label="Cambiar contraseña"
            >
              <KeyRound className="h-4 w-4" />
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              className="rounded-xl border border-pa-border bg-pa-surface p-2 text-pa-text-2 transition hover:text-pa-danger-text"
              aria-label="Cerrar sesión"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </header>

        {/* Page Container */}
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-5 pb-28 md:px-8 md:py-8 md:pb-10">
          {children}
        </main>
      </div>

      {/* Bottom Navigation Mobile (réplica fiel de bottom_nav_menu.xml) */}
      <nav
        aria-label="Navegación móvil"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-pa-border bg-pa-bg/95 px-2 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden"
      >
        <div className="mx-auto grid max-w-md grid-cols-4 py-2">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active =
              pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                prefetch={true}
                className="flex flex-col items-center gap-1 py-1"
              >
                <span
                  className={`flex h-8 w-14 items-center justify-center rounded-full transition ${
                    active ? 'bg-pa-gold-container text-pa-gold' : 'text-pa-text-2'
                  }`}
                >
                  <Icon className="h-5 w-5" />
                </span>
                <span
                  className={`text-[11px] leading-none ${
                    active ? 'font-bold text-pa-gold' : 'font-medium text-pa-text-2'
                  }`}
                >
                  {item.label}
                </span>
              </Link>
            );
          })}
        </div>
      </nav>

      <AccessibilityModal />
    </div>
  );
}
