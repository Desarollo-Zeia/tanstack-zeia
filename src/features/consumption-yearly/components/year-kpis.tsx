import type { ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { FigureParts } from '../lib/yearly-format'
import { kpiGridColumns, staggerStyle } from '../lib/yearly-layout'
import { DeltaPill, StateCard } from './year-ui'

export interface KpiCardProps {
  /** Rótulo de la tarjeta; también es su nombre para lectores de pantalla. */
  label: string
  icon: LucideIcon
  /** Color del ícono (hex). */
  color: string
  figure: FigureParts
  /** Una o dos líneas chicas debajo de la cifra ("≈ 12,044 kWh al mes"). */
  context?: ReactNode
  /** Parte del total (0 a 1) en una barra fina debajo del contexto. */
  share?: { value: number; color: string }
  /** Variación en % y contra qué se compara ("vs ago–sep 2025"). Va abajo de todo. */
  change?: { pct: number | null; label: string } | null
  /** Lo que va abajo cuando no hay con qué comparar. */
  note?: ReactNode
  /** Enlace al detalle de esta cifra (p. ej. la luz → el Mapa de Red). Va sobre la variación. */
  action?: ReactNode
}

/**
 * Una cifra del año. Todas las tarjetas tienen las mismas filas (rótulo, cifra,
 * contexto y, abajo, la variación) para que queden alineadas en la fila.
 */
function KpiCard({ label, icon: Icon, color, figure, context, share, change, note, action, index }: KpiCardProps & { index: number }) {
  const hasChange = change != null && change.pct != null && Number.isFinite(change.pct)
  return (
    <div
      role="group"
      aria-label={label}
      className="network-tray-in flex min-w-0 flex-col rounded-xl border border-border/70 bg-card p-4 shadow-soft"
      style={staggerStyle(index)}
    >
      <div className="flex items-start justify-between gap-3">
        <p className="label-executive pt-1 leading-snug">{label}</p>
        <span
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
          style={{ backgroundColor: `${color}1A`, color }}
        >
          <Icon className="h-4 w-4" aria-hidden="true" />
        </span>
      </div>

      <p className="mt-1 truncate font-mono text-[26px] font-bold leading-tight tracking-tight tabular-nums text-foreground">
        {figure.prefix && <span className="mr-px text-lg font-semibold text-text-secondary">{figure.prefix}</span>}
        {figure.value}
        {figure.suffix && (
          <>
            {' '}
            <span className="font-sans text-sm font-semibold tracking-normal text-text-secondary">{figure.suffix}</span>
          </>
        )}
      </p>

      {context && <div className="mt-1 text-xs leading-relaxed text-text-muted">{context}</div>}

      {share && (
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-black/[0.06]">
          <div
            className="h-full rounded-full"
            style={{ width: `${Math.max(0, Math.min(1, share.value)) * 100}%`, backgroundColor: share.color }}
          />
        </div>
      )}

      {action && <div className="mt-2.5">{action}</div>}

      <div className="mt-auto flex min-h-6 flex-wrap items-center gap-x-1.5 gap-y-1 pt-3 text-xs text-text-muted">
        {hasChange ? (
          <>
            <DeltaPill pct={change.pct} />
            <span>{change.label}</span>
          </>
        ) : (
          note
        )}
      </div>
    </div>
  )
}

/** Fila de 2 a 4 tarjetas con las cifras del año. */
export function KpiRow({ cards }: { cards: KpiCardProps[] }) {
  return (
    <div className={cn('grid gap-3', kpiGridColumns(cards.length))}>
      {cards.map((card, index) => (
        <KpiCard key={card.label} {...card} index={index} />
      ))}
    </div>
  )
}

/** Lo mismo mientras cargan los datos: tarjetas grises del mismo tamaño. */
export function KpiRowSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div className={cn('grid gap-3', kpiGridColumns(count))} aria-hidden="true">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="rounded-xl border border-border/70 bg-card p-4 shadow-soft">
          <div className="h-3 w-24 animate-pulse rounded bg-muted" />
          <div className="mt-3 h-8 w-3/4 animate-pulse rounded bg-muted" />
          <div className="mt-3 h-4 w-1/2 animate-pulse rounded bg-muted" />
        </div>
      ))}
    </div>
  )
}

/** Página cargando: las tarjetas en gris y la gráfica con el spinner. */
export function LoadingState({ text, cards = 4 }: { text: string; cards?: number }) {
  return (
    <div className="space-y-4">
      <KpiRowSkeleton count={cards} />
      <StateCard loading text={text} />
    </div>
  )
}
