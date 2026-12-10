import type { LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { CycleRow } from '../lib/sede-breakdown'
import type { YearlyMetric } from '../lib/yearly-data'
import { currencySymbol, formatAmount, formatConsumption, formatNumber, formatPeriod, monthName } from '../lib/yearly-format'
import { DeltaText, StatusTags } from './year-ui'

export interface CycleTableLane {
  key: string
  label: string
  icon: LucideIcon
  color: string
  unit: string
  /** Moneda en la que se compara el monto. */
  currency: string | null
  rows: CycleRow[]
}

interface CycleTableProps {
  year: number
  lanes: CycleTableLane[]
  metric: YearlyMetric
  selectedMonth: number | null
  onSelectMonth: (month: number) => void
}

function amountsText(amounts: Record<string, number>): string {
  const entries = Object.entries(amounts)
  return entries.length > 0 ? entries.map(([currency, amount]) => formatAmount(amount, currency)).join(' + ') : '—'
}

function rateText(rate: CycleRow['rate']): string | null {
  if (!rate) return null
  const symbol = rate.currency ? currencySymbol(rate.currency) : ''
  return `${symbol}${formatNumber(rate.value, 4)} por ${rate.unit}`
}

/**
 * Los ciclos del año de una sede, del más reciente al más antiguo: consumo, monto,
 * tarifa y cuánto cambió contra el ciclo anterior y contra el mismo mes del año
 * pasado. Todo sale de `consumption-yearly`. Un clic en una fila elige ese mes en
 * la gráfica (y al revés).
 */
export function CycleTable({ year, lanes, metric, selectedMonth, onSelectMonth }: CycleTableProps) {
  return (
    <div className="space-y-4 px-3 pb-3 pt-3 sm:px-5">
      {lanes.map((lane) => {
        const Icon = lane.icon
        return (
          <div key={lane.key}>
            {lanes.length > 1 && (
              <p className="mb-1.5 flex items-center gap-1.5 text-sm font-semibold text-foreground">
                <Icon className="h-4 w-4" style={{ color: lane.color }} aria-hidden="true" />
                {lane.label}
              </p>
            )}
            {lane.rows.length === 0 ? (
              <p className="rounded-lg bg-black/[0.03] px-3 py-4 text-center text-sm text-text-muted">Sin ciclos en {year}.</p>
            ) : (
              <div className="overflow-x-auto scrollbar-thin">
                <table className="w-full min-w-[460px] text-left text-sm" aria-label={`Ciclos de ${lane.label.toLowerCase()} ${year}`}>
                  <thead>
                    <tr className="border-b border-border/70 text-[11px] uppercase tracking-wide text-text-muted">
                      <th scope="col" className="py-2 pr-3 font-semibold">Mes</th>
                      <th scope="col" className="py-2 pr-3 text-right font-semibold">Consumo</th>
                      <th scope="col" className="py-2 pr-3 text-right font-semibold">Monto</th>
                      <th scope="col" className="py-2 pr-3 text-right font-semibold">vs ciclo anterior</th>
                      <th scope="col" className="py-2 text-right font-semibold">vs {year - 1}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {lane.rows.map((row) => {
                      const selected = row.month === selectedMonth
                      // La diferencia va en la moneda de los dos ciclos que se comparan.
                      const formatDiff = (value: number) =>
                        metric === 'monto' ? formatAmount(value, row.valueCurrency ?? lane.currency) : formatConsumption(value, lane.unit)
                      const rate = rateText(row.rate)
                      return (
                        <tr
                          key={row.month}
                          onClick={() => onSelectMonth(row.month)}
                          className={cn(
                            'cursor-pointer border-b border-border/50 align-top transition-colors last:border-0',
                            selected ? 'bg-black/[0.04]' : 'hover:bg-black/[0.02]'
                          )}
                        >
                          <td className="py-2 pr-3">
                            <button
                              type="button"
                              onClick={(event) => {
                                event.stopPropagation()
                                onSelectMonth(row.month)
                              }}
                              aria-pressed={selected}
                              className="rounded text-left font-medium text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                            >
                              {monthName(row.month, 'title')}
                            </button>
                            <p className="text-[11px] text-text-muted">
                              {formatPeriod(row.data.period_start, row.data.period_end)}
                              {row.inProgress && ' · en curso'}
                            </p>
                            {!row.inProgress && <StatusTags reasons={row.data.partial_reasons} className="mt-1" />}
                          </td>
                          <td className="py-2 pr-3 text-right font-mono tabular-nums text-foreground">
                            {formatConsumption(row.consumption, lane.unit)}
                          </td>
                          <td className="py-2 pr-3 text-right">
                            <span className="font-mono tabular-nums text-foreground">{amountsText(row.amounts)}</span>
                            {rate && <p className="font-mono text-[11px] tabular-nums text-text-muted">{rate}</p>}
                          </td>
                          <td className="py-2 pr-3 text-right">
                            {row.diffPrevious != null ? (
                              <>
                                <span className="font-mono tabular-nums text-text-secondary">
                                  {row.diffPrevious > 0 ? '+' : row.diffPrevious < 0 ? '−' : ''}
                                  {formatDiff(Math.abs(row.diffPrevious))}
                                </span>
                                <DeltaText pct={row.pctPrevious} className="block text-[11px]" />
                              </>
                            ) : (
                              <span className="text-text-muted">—</span>
                            )}
                          </td>
                          <td className="py-2 text-right">
                            {row.pctYearAgo != null ? (
                              <DeltaText pct={row.pctYearAgo} className="text-xs" />
                            ) : (
                              <span className="text-text-muted">—</span>
                            )}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}
