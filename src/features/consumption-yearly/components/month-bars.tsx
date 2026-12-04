import { cn } from '@/lib/utils'
import { emptyMonthRuns, percentChange } from '../lib/yearly-data'
import { describeGap, monthName } from '../lib/yearly-format'
import { DeltaText } from './year-ui'

export interface MonthBarDatum {
  value: number | null
  /** Mismo mes del año anterior (se dibuja como una marca punteada). */
  previous: number | null
  /** El dato todavía puede cambiar (ciclo en curso, lecturas tardías, sin totales). */
  unsettled: boolean
  /** Es el ciclo vigente: va a medias, así que no se compara con el año anterior. */
  inProgress?: boolean
}

interface MonthBarsProps {
  /** Los 12 meses, de enero a diciembre. */
  data: MonthBarDatum[]
  year: number
  color: string
  /** Texto corto encima de cada barra ("8,311", "S/58.2k"). */
  formatLabel: (value: number) => string
  /** Texto completo para el título y los lectores de pantalla. */
  formatFull: (value: number) => string
  selectedMonth: number | null
  peakMonth: number | null
  onSelect: (month: number) => void
  /** Alto del área de las barras, en px. */
  height?: number
  showMonthNames?: boolean
  /** Muestra la variación contra el mismo mes del año anterior debajo del valor. */
  showYearChange?: boolean
  /** Rotula los tramos de meses sin datos (en el dashboard general, una vez si se repiten). */
  showGapLabels?: boolean
  /** Gráfica angosta (al lado del Mapa de Red): el monto encima de cada barra va más chico para que no se pise. */
  compact?: boolean
}

/** Las barras más altas ocupan esta fracción del alto: el resto queda para los textos de encima. */
const BAR_ROOM = 0.72

/**
 * Los 12 meses como columnas: cada barra lleva su valor escrito encima, la marca
 * del año anterior y la variación, así no hace falta una tabla aparte.
 * Cada columna es un botón: un clic muestra ese mes en el detalle (la columna
 * del mes del detalle queda resaltada).
 */
export function MonthBars({
  data,
  year,
  color,
  formatLabel,
  formatFull,
  selectedMonth,
  peakMonth,
  onSelect,
  height = 220,
  showMonthNames = true,
  showYearChange = true,
  showGapLabels = true,
  compact = false,
}: MonthBarsProps) {
  const max = Math.max(0, ...data.flatMap((d) => [d.value ?? 0, d.previous ?? 0]))
  const heightOf = (value: number) => (max > 0 ? (value / max) * 100 * BAR_ROOM : 0)
  // Tramos sin nada que dibujar (ni este año ni el anterior): se rotulan para que el hueco se entienda.
  const gaps = showGapLabels ? emptyMonthRuns(data.map((d) => d.value == null && d.previous == null)) : []

  return (
    <div className="relative">
      <div role="group" aria-label={`Meses de ${year}`} className="flex gap-1 sm:gap-1.5">
        {data.map((d, index) => {
          const month = index + 1
          const selected = month === selectedMonth
          const hasValue = d.value != null
          const name = monthName(month, 'title')
          const description = [
            `${name} ${year}: ${hasValue ? formatFull(d.value!) : 'sin ciclo de facturación'}`,
            d.previous != null ? `${name} ${year - 1}: ${formatFull(d.previous)}` : null,
            d.inProgress ? 'ciclo en curso' : d.unsettled ? 'puede cambiar' : null,
          ]
            .filter(Boolean)
            .join('. ')

          return (
            <button
              key={month}
              type="button"
              onClick={() => onSelect(month)}
              aria-pressed={selected}
              aria-label={description}
              title={description}
              className={cn(
                'group relative flex min-w-0 flex-1 flex-col rounded-lg pt-1 transition-colors',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40',
                selected ? 'bg-black/[0.04]' : 'hover:bg-black/[0.025]'
              )}
            >
              <span className="relative block w-full" style={{ height }}>
                {hasValue ? (
                  <span
                    className="absolute bottom-0 left-1/2 block w-[58%] max-w-[44px] -translate-x-1/2 rounded-t-md transition-[height] duration-500"
                    style={{
                      height: `${Math.max(heightOf(d.value!), 1.5)}%`,
                      background: d.unsettled
                        ? `repeating-linear-gradient(135deg, ${color} 0 5px, ${color}8C 5px 9px)`
                        : color,
                    }}
                  />
                ) : (
                  <span className="absolute bottom-0.5 left-1/2 block h-[3px] w-[36%] -translate-x-1/2 rounded-full bg-black/[0.07]" />
                )}
                {d.previous != null && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute left-1/2 w-[72%] max-w-[54px] -translate-x-1/2 border-t-2 border-dashed border-[#4D5A63]/60"
                    style={{ bottom: `${heightOf(d.previous)}%` }}
                  />
                )}
                {hasValue && (
                  // El texto va sobre lo más alto de la columna (la barra o la marca del año anterior), sin taparlas.
                  <span
                    className="absolute inset-x-0 hidden flex-col items-center leading-tight sm:flex"
                    style={{ bottom: `calc(${Math.max(heightOf(d.value!), d.previous != null ? heightOf(d.previous) : 0)}% + 5px)` }}
                  >
                    {month === peakMonth && (
                      <span className="text-[9px] font-semibold uppercase tracking-wide text-danger">Más alto</span>
                    )}
                    <span
                      className={cn('font-mono font-semibold tabular-nums text-foreground', compact ? 'text-[10px]' : 'text-[11px]')}
                    >
                      {formatLabel(d.value!)}
                    </span>
                    {showYearChange && !d.inProgress && (
                      <DeltaText pct={percentChange(d.value, d.previous)} className="text-[10px]" />
                    )}
                  </span>
                )}
              </span>
              <span className="block h-px w-full bg-black/10" />
              {showMonthNames && (
                <span className="flex justify-center py-1.5">
                  <span
                    className={cn(
                      'rounded-full px-1.5 text-[11px] leading-5',
                      selected ? 'font-semibold text-foreground' : hasValue ? 'text-text-secondary' : 'text-text-muted/60'
                    )}
                    style={selected ? { backgroundColor: `${color}33` } : undefined}
                  >
                    {monthName(month, 'axis')}
                  </span>
                </span>
              )}
            </button>
          )
        })}
      </div>
      {gaps.map((gap) => {
        const label = describeGap(gap.start, gap.end, year)
        return (
          <span
            key={gap.start}
            aria-hidden="true"
            className="pointer-events-none absolute top-0 hidden items-center px-1.5 sm:flex"
            style={{
              left: `${((gap.start - 1) / 12) * 100}%`,
              width: `${((gap.end - gap.start + 1) / 12) * 100}%`,
              height,
            }}
          >
            <span className="flex-1 border-t border-dashed border-black/[0.12]" />
            <span className="mx-2 whitespace-nowrap rounded-full border border-border/80 bg-card px-2.5 py-0.5 text-[11px] text-text-muted">
              {gap.end - gap.start + 1 >= 5 ? label.long : label.short}
            </span>
            <span className="flex-1 border-t border-dashed border-black/[0.12]" />
          </span>
        )
      })}
    </div>
  )
}
