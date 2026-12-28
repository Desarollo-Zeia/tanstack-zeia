import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'
import { monthName } from '../lib/yearly-format'
import { DeltaText } from './year-ui'

export interface DistributionRow {
  month: number
  consumption: string
  amount: string
  /** Tarifa unitaria del ciclo (solo con un inmueble): "S/0.6512 por kWh". */
  rate?: string | null
  period: string
  /** Variación frente al mismo mes del año anterior (null con el ciclo en curso). */
  change: number | null
  /** «en curso» o «puede cambiar». */
  tag?: string | null
}

interface DistributionTableProps {
  /** Nombre de la tabla para los lectores de pantalla ("Luz: distribución de 2026"). */
  caption: string
  unit: string
  /** Símbolo de la moneda de los montos ("S/"); null si no hay montos. */
  currency: string | null
  year: number
  /** Rótulo del año anterior («2025» o «2024/25»). Sin él: year - 1. */
  prevYearLabel?: string
  /** De qué es la variación: «del monto» o «del consumo». */
  changeOf: string
  rows: DistributionRow[]
  selectedMonth: number | null
  onSelectMonth: (month: number) => void
  emptyText: string
  footer?: ReactNode
}

const HEAD = 'pb-2.5 pr-4 text-[13px] font-medium text-text-secondary last:pr-0'
const CELL = 'py-2 pr-4 last:pr-0'

/**
 * La distribución del año mes a mes, como en el diseño: mes, consumo, monto y
 * período del ciclo, más la variación contra el mismo mes del año anterior. Cada mes
 * suma los ciclos que terminan en él. Un clic en una fila elige ese mes en la gráfica.
 */
export function DistributionTable({
  caption,
  unit,
  currency,
  year,
  prevYearLabel,
  changeOf,
  rows,
  selectedMonth,
  onSelectMonth,
  emptyText,
  footer,
}: DistributionTableProps) {
  if (rows.length === 0) {
    return <p className="mx-5 mb-5 mt-4 rounded-lg bg-black/[0.03] px-3 py-6 text-center text-sm text-text-muted">{emptyText}</p>
  }
  const showChange = rows.some((r) => r.change != null)
  const previousLabel = prevYearLabel ?? String(year - 1)

  return (
    <div className="px-5 pb-4 pt-3">
      <div className="overflow-x-auto scrollbar-thin">
        <table className="w-full min-w-[520px] text-left text-sm" aria-label={caption}>
          <thead>
            <tr className="border-b border-border">
              <th scope="col" className={HEAD}>Mes</th>
              <th scope="col" className={cn(HEAD, 'text-right')}>Consumo en {unit}</th>
              <th scope="col" className={cn(HEAD, 'text-right')}>Monto{currency ? ` en ${currency}` : ''}</th>
              <th scope="col" className={cn(HEAD, 'text-right')}>Periodo</th>
              {showChange && (
                <th scope="col" className={cn(HEAD, 'text-right')} title={`Variación ${changeOf} frente al mismo mes de ${previousLabel}`}>
                  vs {previousLabel}
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const selected = row.month === selectedMonth
              return (
                <tr
                  key={row.month}
                  onClick={() => onSelectMonth(row.month)}
                  className={cn('cursor-pointer align-top transition-colors', selected ? 'bg-black/[0.04]' : 'hover:bg-black/[0.02]')}
                >
                  <td className={cn(CELL, 'pl-1')}>
                    <button
                      type="button"
                      onClick={(event) => {
                        event.stopPropagation()
                        onSelectMonth(row.month)
                      }}
                      aria-pressed={selected}
                      className="rounded text-left font-medium text-primary transition-colors hover:text-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                    >
                      {monthName(row.month, 'title')}
                    </button>
                    {row.tag && <span className="ml-1.5 text-[10px] font-medium text-warning">{row.tag}</span>}
                  </td>
                  <td className={cn(CELL, 'text-right font-mono tabular-nums text-foreground')}>{row.consumption}</td>
                  <td className={cn(CELL, 'text-right')}>
                    <span className="font-mono tabular-nums text-foreground">{row.amount}</span>
                    {row.rate && <span className="block font-mono text-[11px] tabular-nums text-text-muted">{row.rate}</span>}
                  </td>
                  <td className={cn(CELL, 'whitespace-nowrap text-right text-text-secondary')}>{row.period}</td>
                  {showChange && (
                    <td className={cn(CELL, 'text-right')}>
                      {row.change != null ? <DeltaText pct={row.change} className="text-xs" /> : <span className="text-text-muted">—</span>}
                    </td>
                  )}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      {footer && <div className="mt-3 space-y-0.5 text-right text-[11px] italic text-text-muted">{footer}</div>}
    </div>
  )
}
