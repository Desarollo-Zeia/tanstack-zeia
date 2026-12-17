import { StateCard } from './year-ui'

/** La cabecera mientras cargan los datos: los inmuebles y el año a la izquierda, el total a la derecha. */
function HeroSkeleton() {
  return (
    <div
      aria-hidden="true"
      className="grid rounded-2xl border border-border/70 bg-card shadow-soft lg:grid-cols-[minmax(280px,2fr)_minmax(0,3fr)]"
    >
      <div className="space-y-4 rounded-t-2xl bg-[#F5F5F0] px-6 py-5 lg:rounded-l-2xl lg:rounded-tr-none">
        <div className="h-3 w-16 animate-pulse rounded bg-black/[0.06]" />
        <div className="h-9 w-2/3 animate-pulse rounded bg-black/[0.06] sm:h-11 lg:h-10 xl:h-12" />
        <div className="h-3 w-20 animate-pulse rounded bg-black/[0.06]" />
        <div className="h-9 w-28 animate-pulse rounded bg-black/[0.06] sm:h-11 lg:h-10 xl:h-12" />
      </div>
      <div className="space-y-3 px-6 py-5 lg:pl-9">
        <div className="h-3 w-24 animate-pulse rounded bg-muted" />
        <div className="h-12 w-1/2 animate-pulse rounded bg-muted" />
        <div className="h-4 w-1/3 animate-pulse rounded bg-muted" />
        <div className="h-2 w-full animate-pulse rounded-full bg-muted" />
      </div>
    </div>
  )
}

/** Las tarjetas de cifras mientras cargan. */
function KpiSkeleton() {
  return (
    <div aria-hidden="true" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
      {Array.from({ length: 5 }, (_, i) => (
        <div key={i} className="space-y-2.5 rounded-xl border border-border/70 bg-card px-4 py-3.5 shadow-soft">
          <div className="h-3 w-2/3 animate-pulse rounded bg-muted" />
          <div className="h-7 w-3/4 animate-pulse rounded bg-muted" />
        </div>
      ))}
    </div>
  )
}

/** Página cargando: la cabecera y las cifras en gris, y la gráfica con el spinner. */
export function LoadingState({ text }: { text: string }) {
  return (
    <div className="space-y-4">
      <HeroSkeleton />
      <KpiSkeleton />
      <StateCard loading text={text} />
    </div>
  )
}
