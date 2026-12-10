import type { ReactNode } from 'react'
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react'

interface YearToolbarProps {
  /** Solo el título, sin subtítulo: el espacio es para la cabecera y la gráfica. */
  title: string
  /** Va a la izquierda del título: el menú «Módulos» de las pantallas sin sidebar. */
  leading?: ReactNode
  isLoading: boolean
  years: number[]
  year: number | null
  onYearChange: (year: number) => void
}

/**
 * Título de la página y, a la derecha, el año: siempre visible, porque es lo que
 * dicen todas las cifras de la página (con un solo año, las flechas quedan
 * apagadas). La sede se elige en la cabecera (`SedePicker`), junto al gasto total.
 */
export function YearToolbar({ title, leading, isLoading, years, year, onYearChange }: YearToolbarProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
      <div className="flex items-start gap-3">
        {/* A la altura de la línea del título (mismo alto: 32 px) */}
        {leading && <div className="shrink-0">{leading}</div>}
        <h1 className="text-2xl font-bold text-text-primary">{title}</h1>
      </div>

      {isLoading ? (
        <div className="h-8 w-36 animate-pulse rounded-lg bg-black/[0.05]" />
      ) : (
        <YearStepper years={years} year={year} onChange={onYearChange} />
      )}
    </div>
  )
}

const STEP_BUTTON =
  'flex h-8 w-8 items-center justify-center rounded-md text-text-secondary transition-colors hover:bg-white hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 disabled:pointer-events-none disabled:opacity-30'

/** El año a la vista con flechas al anterior y al siguiente que tengan ciclos. */
function YearStepper({ years, year, onChange }: { years: number[]; year: number | null; onChange: (year: number) => void }) {
  if (year == null) return null
  const sorted = [...years].sort((a, b) => a - b)
  const previous = [...sorted].reverse().find((y) => y < year) ?? null
  const next = sorted.find((y) => y > year) ?? null
  const onlyOne = previous == null && next == null
  return (
    <div
      role="group"
      aria-label="Año"
      className="flex h-8 items-center rounded-lg bg-black/[0.05] px-0.5"
      title={onlyOne ? `Solo hay ciclos de facturación en ${year}` : undefined}
    >
      <button
        type="button"
        className={STEP_BUTTON}
        disabled={previous == null}
        onClick={() => previous != null && onChange(previous)}
        aria-label={previous != null ? `Ver ${previous}` : `No hay ciclos antes de ${year}`}
        title={previous != null ? `Ver ${previous}` : `No hay ciclos antes de ${year}`}
      >
        <ChevronLeft className="h-4 w-4" aria-hidden="true" />
      </button>
      <span className="flex items-center gap-1.5 px-2 text-[13px] font-semibold text-foreground">
        <CalendarDays className="h-3.5 w-3.5 text-text-muted" aria-hidden="true" />
        <span className="font-normal text-text-muted">Año</span>
        <span className="font-mono tabular-nums" aria-live="polite">
          {year}
        </span>
      </span>
      <button
        type="button"
        className={STEP_BUTTON}
        disabled={next == null}
        onClick={() => next != null && onChange(next)}
        aria-label={next != null ? `Ver ${next}` : `No hay ciclos después de ${year}`}
        title={next != null ? `Ver ${next}` : `No hay ciclos después de ${year}`}
      >
        <ChevronRight className="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
  )
}
