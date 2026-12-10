import { useState, type ReactNode } from 'react'
import { ChevronDown } from 'lucide-react'
import { cn } from '@/lib/utils'
import { DeltaText, SectionCard } from './year-ui'

export interface RankingSegment {
  value: number
  color: string
  /** Para el título al pasar el mouse ("Luz: S/4,987"). */
  label: string
}

export interface RankingRow {
  id: number
  name: string
  /** Partes de la barra (una sola, o luz + agua). */
  segments: RankingSegment[]
  total: number
  totalLabel: string
  /** Variación en % frente a los mismos meses del año anterior. */
  change: number | null
}

interface SedeRankingProps {
  title: string
  description: ReactNode
  rows: RankingRow[]
  onSelect: (id: number) => void
  /** Filas visibles antes de "Ver todas". */
  limit?: number
  className?: string
}

/**
 * Ranking de sedes con barras grandes y el valor escrito al final de cada barra.
 * Un clic en una sede la elige en el filtro (como un clic en el Mapa de Red).
 */
export function SedeRanking({ title, description, rows, onSelect, limit = 10, className }: SedeRankingProps) {
  const [expanded, setExpanded] = useState(false)
  const visible = expanded ? rows : rows.slice(0, limit)
  const max = Math.max(0, ...rows.map((r) => r.total))

  return (
    <SectionCard title={title} description={description} className={cn('pb-3', className)}>
      <ol className="mt-3 space-y-0.5 px-3">
        {visible.map((row, index) => {
          const share = max > 0 ? row.total / max : 0
          return (
            <li key={row.id}>
              <button
                type="button"
                onClick={() => onSelect(row.id)}
                title={`Ver solo ${row.name}`}
                className="group grid w-full grid-cols-[1.25rem_minmax(0,1fr)] items-center gap-x-3 gap-y-1 rounded-lg px-2 py-2 text-left transition-colors hover:bg-black/[0.03] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 sm:grid-cols-[1.25rem_minmax(0,11rem)_minmax(0,1fr)] lg:grid-cols-[1.25rem_minmax(0,14rem)_minmax(0,1fr)]"
              >
                <span className="font-mono text-[11px] text-text-muted">{index + 1}</span>
                <span className="truncate text-sm font-medium text-foreground group-hover:text-primary">{row.name}</span>
                {/* Todas las barras miden contra el mismo ancho; el monto va en una columna fija a la derecha */}
                <span className="col-start-2 grid min-w-0 grid-cols-[minmax(0,1fr)_10.5rem] items-center gap-x-3 sm:col-start-auto">
                  <span className="block min-w-0">
                    <span className="flex h-3 overflow-hidden rounded-full" style={{ width: `${share * 100}%`, minWidth: 4 }}>
                      {row.segments.map((segment) => (
                        <span
                          key={segment.label}
                          title={segment.label}
                          className="block h-full"
                          style={{ width: `${row.total > 0 ? (segment.value / row.total) * 100 : 0}%`, backgroundColor: segment.color }}
                        />
                      ))}
                    </span>
                  </span>
                  <span className="flex min-w-0 items-baseline gap-2">
                    <span className="truncate font-mono text-xs font-semibold tabular-nums text-foreground">{row.totalLabel}</span>
                    <DeltaText pct={row.change} className="shrink-0 text-[11px]" />
                  </span>
                </span>
              </button>
            </li>
          )
        })}
      </ol>

      {rows.length > limit && (
        <button
          type="button"
          onClick={() => setExpanded((value) => !value)}
          className="mx-3 mt-1 inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold text-primary transition-colors hover:text-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
        >
          {expanded ? 'Ver menos' : `Ver las ${rows.length} sedes`}
          <ChevronDown className={cn('h-3.5 w-3.5 transition-transform', expanded && 'rotate-180')} aria-hidden="true" />
        </button>
      )}
    </SectionCard>
  )
}
