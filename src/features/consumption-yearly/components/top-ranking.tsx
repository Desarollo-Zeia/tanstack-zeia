import { useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { cn } from '@/lib/utils'
import { DeltaText } from './year-ui'

export interface TopRow {
  key: string
  name: string
  /** Lo que mide la barra (lo que ordena el TOP). */
  value: number
  /** La cifra que ordena ("S/35,000"), en negrita al final de la barra. */
  primary: string
  /** La otra cifra, debajo ("13,500 m³"). */
  secondary?: string | null
  /** Variación en % frente al mismo período del año anterior. */
  change?: number | null
  /** Rótulo chico al lado del nombre ("en curso"). */
  tag?: string | null
  selected?: boolean
  /** Qué hace el clic ("Ver solo Jockey Plaza"). */
  title: string
}

interface TopRankingProps {
  /** Nombre de la lista para los lectores de pantalla ("Luz: inmuebles con mayor gasto"). */
  label: string
  rows: TopRow[]
  color: string
  onSelect: (key: string) => void
  /** Filas visibles antes de «Ver todos». */
  limit?: number
  /** «Ver los 12 inmuebles». */
  moreLabel: (count: number) => string
  emptyText: string
}

/** La barra más larga deja este ancho para las cifras escritas a su lado. */
const LABEL_ROOM = '7.5rem'

/**
 * Un TOP como en el diseño: barras de mayor a menor con sus dos cifras escritas al
 * final de cada una. Un clic elige la fila (el inmueble en el filtro, o el mes en la
 * gráfica).
 */
export function TopRanking({ label, rows, color, onSelect, limit = 5, moreLabel, emptyText }: TopRankingProps) {
  const [expanded, setExpanded] = useState(false)
  if (rows.length === 0) {
    return <p className="mx-2 rounded-lg bg-black/[0.03] px-3 py-4 text-center text-sm text-text-muted">{emptyText}</p>
  }
  const visible = expanded ? rows : rows.slice(0, limit)
  const max = Math.max(0, ...rows.map((r) => r.value))

  return (
    <div>
      <ol aria-label={label} className="space-y-0.5">
        {visible.map((row, index) => {
          const share = max > 0 ? Math.max(0, row.value) / max : 0
          return (
            <li key={row.key}>
              <button
                type="button"
                onClick={() => onSelect(row.key)}
                aria-pressed={row.selected ?? undefined}
                title={row.title}
                className={cn(
                  'group grid w-full grid-cols-[1.25rem_minmax(0,8.5rem)_minmax(0,1fr)] items-center gap-x-3 rounded-lg px-2 py-2 text-left transition-colors',
                  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40',
                  row.selected ? 'bg-black/[0.05]' : 'hover:bg-black/[0.03]'
                )}
              >
                <span className="font-mono text-[11px] text-text-muted">{index + 1}</span>
                <span className="min-w-0">
                  <span className="block truncate text-[13px] font-medium text-foreground group-hover:text-primary">{row.name}</span>
                  {row.tag && <span className="block text-[10px] font-medium leading-3 text-warning">{row.tag}</span>}
                </span>
                {/* La barra mide contra la más alta; las cifras van pegadas a su final */}
                <span className="flex min-w-0 items-center gap-2">
                  <span
                    className="block h-3 shrink-0 rounded-full transition-[width] duration-500"
                    style={{ width: `calc((100% - ${LABEL_ROOM}) * ${share})`, minWidth: 4, backgroundColor: color }}
                  />
                  <span className="min-w-0 leading-tight">
                    <span className="block truncate font-mono text-xs font-semibold tabular-nums text-foreground">{row.primary}</span>
                    {(row.secondary || row.change != null) && (
                      <span className="flex min-w-0 items-baseline gap-1.5">
                        {row.secondary && <span className="truncate font-mono text-[11px] tabular-nums text-text-muted">{row.secondary}</span>}
                        <DeltaText pct={row.change ?? null} className="shrink-0 text-[10px]" />
                      </span>
                    )}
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
          className="mx-2 mt-1 inline-flex items-center gap-1 rounded-md py-1 text-xs font-semibold text-primary transition-colors hover:text-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
        >
          {expanded ? 'Ver menos' : moreLabel(rows.length)}
          <ChevronDown className={cn('h-3.5 w-3.5 transition-transform', expanded && 'rotate-180')} aria-hidden="true" />
        </button>
      )}
    </div>
  )
}
