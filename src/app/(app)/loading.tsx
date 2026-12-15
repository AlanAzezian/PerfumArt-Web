export default function AppSectionLoading() {
  return (
    <div className="space-y-5 animate-pulse" aria-busy="true" aria-label="Cargando sección">
      {/* Cabecera skeleton */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-2">
          <div className="h-3 w-36 rounded-full bg-pa-surface-2" />
          <div className="h-8 w-64 rounded-xl bg-pa-surface-2" />
          <div className="h-3.5 w-44 rounded-full bg-pa-surface-2/80" />
        </div>
        <div className="h-11 w-44 rounded-2xl border border-pa-border bg-pa-surface-2" />
      </div>

      {/* Buscador / barra de control skeleton */}
      <div className="h-12 w-full rounded-2xl border border-pa-border bg-pa-surface" />

      {/* Chips skeleton */}
      <div className="flex gap-2 overflow-hidden">
        <div className="h-7 w-16 rounded-full bg-pa-gold-container/50" />
        <div className="h-7 w-20 rounded-full bg-pa-surface-2" />
        <div className="h-7 w-24 rounded-full bg-pa-surface-2" />
        <div className="h-7 w-20 rounded-full bg-pa-surface-2" />
      </div>

      {/* Grid de tarjetas Dark Luxury */}
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        {Array.from({ length: 4 }).map((_, idx) => (
          <div
            key={idx}
            className="rounded-2xl border border-pa-border bg-pa-surface p-4"
          >
            <div className="flex items-center gap-3.5">
              <div className="h-11 w-11 shrink-0 rounded-xl bg-pa-surface-2" />
              <div className="flex-1 space-y-2">
                <div className="h-4 w-3/5 rounded-lg bg-pa-surface-2" />
                <div className="h-3 w-2/5 rounded-lg bg-pa-surface-2/80" />
                <div className="h-3 w-1/2 rounded-lg bg-pa-surface-2/60" />
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
