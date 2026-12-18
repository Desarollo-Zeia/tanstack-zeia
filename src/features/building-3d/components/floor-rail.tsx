import { Layers } from 'lucide-react'
import { cn } from '@/lib/utils'
import { floorName, type FloorSummary } from '@/features/dashboard/lib/building-feeders'
import { levelTag } from '@/features/dashboard/lib/building-layout'
import type { FloorLook } from '../lib/scene-appearance'

interface FloorRailProps {
  /** Pisos de arriba hacia abajo (`floorSummaries`). */
  floors: FloorSummary[]
  looks: ReadonlyMap<string, FloorLook>
  /** Piso aislado (o donde se camina). */
  activeId: string | null
  /** En el recorrido siempre hay un piso: no se ofrece «Todo el edificio». */
  walking: boolean
  onPick: (floorId: string | null) => void
  /** Pasar por un piso lo resalta en el 3D. */
  onHover: (floorId: string | null) => void
  className?: string
}

/**
 * Los pisos del edificio, de la azotea al sótano, con lo que consume cada uno
 * (como los rótulos del gemelo isométrico). Elegir uno lo aísla: los de arriba
 * se ocultan y la cámara va hacia él.
 */
export function FloorRail({ floors, looks, activeId, walking, onPick, onHover, className }: FloorRailProps) {
  const highest = Math.max(0, ...floors.map((floor) => floor.kwh))
  return (
    <nav aria-label="Pisos del edificio" className={cn('rounded-xl border border-border/70 bg-white/90 p-1.5 shadow-soft backdrop-blur', className)}>
      <p className="flex items-center gap-1.5 px-2 pb-1 pt-0.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-text-muted">
        <Layers className="h-3 w-3" aria-hidden="true" />
        Pisos
      </p>
      {!walking && (
        <button
          type="button"
          aria-pressed={activeId == null}
          onClick={() => onPick(null)}
          className={cn(
            'flex w-full items-center rounded-lg px-2 py-1.5 text-left text-[12px] font-medium transition-colors',
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40',
            activeId == null ? 'bg-primary/10 text-primary' : 'text-text-secondary hover:bg-black/[0.04] hover:text-foreground'
          )}
        >
          Todo el edificio
        </button>
      )}
      <ul className="space-y-px">
        {floors.map((floor) => {
          const look = looks.get(floor.id)
          const isActive = floor.id === activeId
          const share = highest > 0 ? floor.kwh / highest : 0
          return (
            <li key={floor.id}>
              <button
                type="button"
                aria-pressed={isActive}
                onClick={() => onPick(isActive && !walking ? null : floor.id)}
                onMouseEnter={() => onHover(floor.id)}
                onMouseLeave={() => onHover(null)}
                onFocus={() => onHover(floor.id)}
                onBlur={() => onHover(null)}
                className={cn(
                  'group grid w-full grid-cols-[2.1rem_minmax(0,1fr)_auto] items-center gap-x-2 rounded-lg px-2 py-1 text-left transition-colors',
                  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40',
                  isActive ? 'bg-primary/10' : 'hover:bg-black/[0.04]'
                )}
              >
                <span
                  className={cn(
                    'rounded px-1 py-0.5 text-center font-mono text-[10px] font-semibold tabular-nums',
                    isActive ? 'bg-primary text-white' : 'bg-black/[0.05] text-text-secondary'
                  )}
                >
                  {levelTag(floor.level)}
                </span>
                <span className={cn('truncate text-[12px]', isActive ? 'font-semibold text-foreground' : 'text-text-secondary group-hover:text-foreground')}>
                  {floorName(floor)}
                </span>
                <span className={cn('font-mono text-[10px] tabular-nums', floor.measured.length === 0 ? 'text-text-muted/70' : 'text-text-secondary')}>
                  {look?.cost ?? look?.value ?? ''}
                </span>
                {/* Cuánto consume respecto al piso que más consume */}
                <span aria-hidden="true" className="col-start-2 col-end-4 mt-0.5 h-[3px] overflow-hidden rounded-full bg-black/[0.04]">
                  <span className="block h-full rounded-full bg-primary/70" style={{ width: `${Math.round(share * 100)}%` }} />
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
