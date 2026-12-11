import { StateCard } from './year-ui'

/** La cabecera mientras cargan los datos: la sede y el año a la izquierda, el total a la derecha. */
function HeroSkeleton() {
  return (
    <div
      aria-hidden="true"
      className="grid rounded-2xl border border-border/70 bg-card shadow-soft lg:grid-cols-[minmax(280px,2fr)_minmax(0,3fr)]"
    >
      <div className="space-y-4 rounded-t-2xl bg-[#F5F5F0] px-6 py-5 lg:rounded-l-2xl lg:rounded-tr-none">
        <div className="h-3 w-16 animate-pulse rounded bg-black/[0.06]" />
        <div className="h-8 w-2/3 animate-pulse rounded bg-black/[0.06]" />
        <div className="h-3 w-20 animate-pulse rounded bg-black/[0.06]" />
        <div className="h-8 w-24 animate-pulse rounded bg-black/[0.06]" />
      </div>
      <div className="space-y-3 px-6 py-5 lg:pl-9">
        <div className="h-3 w-24 animate-pulse rounded bg-muted" />
        <div className="h-12 w-1/2 animate-pulse rounded bg-muted" />
        <div className="h-4 w-1/3 animate-pulse rounded bg-muted" />
        <div className="h-10 w-full animate-pulse rounded bg-muted" />
      </div>
    </div>
  )
}

/** Página cargando: la cabecera en gris y la gráfica con el spinner. */
export function LoadingState({ text }: { text: string }) {
  return (
    <div className="space-y-4">
      <HeroSkeleton />
      <StateCard loading text={text} />
    </div>
  )
}
