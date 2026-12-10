import type { ReactNode } from 'react'
import {
  ArrowDownRight,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Minus,
  MousePointerClick,
  RotateCw,
  TriangleAlert,
  type LucideIcon,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { describePartialReasons, formatPercentChange } from '../lib/yearly-format'

const CARD = 'rounded-xl border border-border/70 bg-card text-foreground shadow-soft'

/** Tarjeta de una sección: título chico, una línea de ayuda y acciones a la derecha. */
export function SectionCard({
  title,
  description,
  actions,
  children,
  className,
}: {
  title: ReactNode
  description?: ReactNode
  actions?: ReactNode
  children: ReactNode
  className?: string
}) {
  return (
    <section className={cn(CARD, className)}>
      <header className="flex flex-col gap-x-4 gap-y-2 px-5 pt-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 flex-1">
          <h2 className="text-[15px] font-semibold text-foreground">{title}</h2>
          {description && <p className="mt-0.5 text-xs text-text-muted">{description}</p>}
        </div>
        {actions && <div className="shrink-0">{actions}</div>}
      </header>
      {children}
    </section>
  )
}

const UP = 'text-danger'
const DOWN = 'text-[#1E9E93]'

/**
 * Variación en texto de color. Bajar consumo o gasto es bueno (verde) y subir,
 * malo (rojo), como en el hero de Tarifario.
 */
export function DeltaText({ pct, className }: { pct: number | null; className?: string }) {
  if (pct == null || !Number.isFinite(pct)) return null
  return (
    <span className={cn('font-mono font-semibold tabular-nums', pct > 0 ? UP : DOWN, className)}>
      {formatPercentChange(pct)}
    </span>
  )
}

/** La misma variación como píldora con flecha, para las tarjetas. */
export function DeltaPill({ pct }: { pct: number | null }) {
  if (pct == null || !Number.isFinite(pct)) return null
  const Icon = pct > 0 ? ArrowUpRight : pct < 0 ? ArrowDownRight : Minus
  return (
    <span
      className={cn(
        'inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums',
        pct > 0 ? 'bg-danger/10 text-danger' : pct < 0 ? 'bg-success/15 text-[#1E9E93]' : 'bg-black/[0.05] text-text-secondary'
      )}
    >
      <Icon className="h-3 w-3" aria-hidden="true" />
      {formatPercentChange(pct)}
    </span>
  )
}

/** Motivos de parcialidad como etiquetas, con la explicación al pasar el mouse. */
export function StatusTags({ reasons, className }: { reasons: string[]; className?: string }) {
  const infos = describePartialReasons(reasons)
  if (infos.length === 0) return null
  return (
    <span className={cn('inline-flex flex-wrap gap-1', className)}>
      {infos.map((info) => (
        <span
          key={info.label}
          title={info.hint}
          className={cn(
            'cursor-help whitespace-nowrap rounded-full px-2 py-0.5 text-[10px] font-semibold',
            info.tone === 'warning' ? 'bg-warning/10 text-warning' : 'bg-black/[0.05] text-text-secondary'
          )}
        >
          {info.label}
        </span>
      ))}
    </span>
  )
}

function MonthNavButton({ label, icon: Icon, onClick }: { label: string; icon: LucideIcon; onClick?: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={!onClick}
      aria-label={label}
      title={label}
      className="flex h-8 w-8 items-center justify-center rounded-lg text-text-secondary transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 disabled:pointer-events-none disabled:opacity-30"
    >
      <Icon className="h-4 w-4" aria-hidden="true" />
    </button>
  )
}

/**
 * Tarjeta del detalle de un mes, siempre visible al lado de la gráfica. Las flechas
 * pasan al mes anterior o al siguiente sin volver a la gráfica.
 */
export function DetailCard({
  eyebrow,
  title,
  color,
  onPrevious,
  onNext,
  children,
  className,
}: {
  eyebrow: string
  title: string
  /** Franja de arriba, del color del servicio. */
  color: string
  onPrevious?: () => void
  onNext?: () => void
  children: ReactNode
  className?: string
}) {
  return (
    <aside aria-label={`Detalle de ${title}`} className={cn(CARD, 'flex flex-col overflow-hidden', className)}>
      <span aria-hidden="true" className="block h-[3px] shrink-0" style={{ backgroundColor: color }} />
      <div className="flex shrink-0 items-center gap-2 border-b border-border/70 py-2.5 pl-5 pr-3">
        <div className="min-w-0 flex-1">
          <p className="label-executive">{eyebrow}</p>
          <h2 className="mt-0.5 truncate text-base font-semibold text-foreground">{title}</h2>
        </div>
        <MonthNavButton label="Mes anterior" icon={ChevronLeft} onClick={onPrevious} />
        <MonthNavButton label="Mes siguiente" icon={ChevronRight} onClick={onNext} />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-5 scrollbar-thin">
        <div key={title} className="animate-fade-in space-y-5">
          {children}
        </div>
      </div>
    </aside>
  )
}

/** Bloque del detalle con un rótulo chico arriba. */
export function DetailBlock({ label, children }: { label: string; children: ReactNode }) {
  return (
    <section className="border-t border-border/70 pt-4 first:border-0 first:pt-0">
      <h3 className="label-executive">{label}</h3>
      <div className="mt-2">{children}</div>
    </section>
  )
}

export interface LegendItem {
  kind: 'bar' | 'previous' | 'unsettled' | 'average'
  label: string
  color?: string
}

/** Pie de la gráfica, chico y en gris: leyenda, notas y qué se puede hacer. */
export function ChartLegend({ legend, notes, hint }: { legend: LegendItem[]; notes: string[]; hint?: string }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1.5 border-t border-border/60 px-5 py-2.5">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px]">
        {legend.map((item) => (
          <span key={item.label} className="inline-flex items-center gap-1.5 font-medium text-text-secondary">
            {item.kind === 'previous' ? (
              <span className="w-4 border-t-2 border-dashed border-[#4D5A63]/60" />
            ) : item.kind === 'average' ? (
              <span className="w-4 border-t-[1.5px] border-dotted border-foreground/45" />
            ) : (
              <span
                className="h-2.5 w-2.5 rounded-sm"
                style={{
                  background:
                    item.kind === 'unsettled'
                      ? `repeating-linear-gradient(135deg, ${item.color ?? '#00B7CA'} 0 2px, ${item.color ?? '#00B7CA'}8C 2px 4px)`
                      : item.color,
                }}
              />
            )}
            {item.label}
          </span>
        ))}
        {notes.map((note) => (
          <span key={note} className="text-text-muted">
            {note}
          </span>
        ))}
      </div>
      {hint && (
        <p className="inline-flex items-center gap-1.5 text-[11px] text-text-muted">
          <MousePointerClick className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          {hint}
        </p>
      )}
    </div>
  )
}

/** Mensaje centrado en una tarjeta (cargando, sin datos, sin sedes). */
export function StateCard({ icon: Icon, text, loading }: { icon?: LucideIcon; text: string; loading?: boolean }) {
  return (
    <div className={cn(CARD, 'flex h-[300px] items-center justify-center px-6 text-center')}>
      <div className="flex flex-col items-center gap-3">
        {loading ? (
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
        ) : (
          Icon && <Icon className="h-10 w-10 text-text-muted/40" aria-hidden="true" />
        )}
        <p className="text-sm text-text-muted">{text}</p>
      </div>
    </div>
  )
}

export function ErrorLine({ text, onRetry }: { text: string; onRetry?: () => void }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-warning/40 bg-warning/5 px-4 py-3 text-sm text-warning">
      <span className="flex items-start gap-2">
        <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        {text}
      </span>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-warning shadow-soft transition-colors hover:bg-warning/10"
        >
          <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
          Reintentar
        </button>
      )}
    </div>
  )
}
