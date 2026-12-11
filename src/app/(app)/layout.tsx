import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { AppShell } from '@/components/layout/AppShell';

async function AuthenticatedShell({ children }: { children: React.ReactNode }) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/login');
  }

  return <AppShell userEmail={user.email ?? null}>{children}</AppShell>;
}

function ShellFallback() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-pa-bg text-pa-text">
      <div className="flex flex-col items-center gap-3">
        <div className="h-10 w-10 animate-spin rounded-full border-2 border-pa-border border-t-pa-gold" />
        <p className="text-xs font-semibold uppercase tracking-widest text-pa-gold-muted">
          Cargando laboratorio...
        </p>
      </div>
    </div>
  );
}

export default function ProtectedAppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <Suspense fallback={<ShellFallback />}>
      <AuthenticatedShell>{children}</AuthenticatedShell>
    </Suspense>
  );
}
