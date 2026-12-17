import type { ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { FigureParts } from '../lib/yearly-format'
import { DeltaText } from './year-ui'

export interface KpiItem {
  key: string
  /** «Consumo total de luz» (también es el nombre de la tarjeta para los lectores de pantalla). */
  label: string
  icon: LucideIcon
  color: string
  value: FigureParts
  /** Variación frente a los mismos meses del año anterior, sin el ciclo en curso. */
  change?: { pct: number | null; label: string } | null
  /** Línea chica debajo de la cifra, si no hay variación. */
  note?: ReactNode
  /** Enlace al detalle (el consumo de luz → el Mapa de Red). */
  action?: ReactNode
}

const CARD = 'rounded-xl border border-border/70 bg-card shadow-soft'

/**
 * Las cifras del año en tarjetas chicas, una al lado de la otra: el consumo y el
 * monto de cada servicio y cuántos inmuebles entran.
 */
export function YearKpis({ items }: { items: KpiItem[] }) {
  return (
    <ul
      className={cn(
        'grid gap-3 sm:grid-cols-2',
        items.length >= 5 ? 'lg:grid-cols-3 xl:grid-cols-5' : items.length === 4 ? 'lg:grid-cols-4' : 'lg:grid-cols-3'
      )}
    >
      {items.map((item) => {
        const Icon = item.icon
        const hasChange = item.change != null && item.change.pct != null && Number.isFinite(item.change.pct)
        return (
          <li key={item.key} role="group" aria-label={item.label} className={cn(CARD, 'flex min-w-0 flex-col px-4 py-3.5')}>
            <p className="truncate text-xs font-medium text-text-secondary">{item.label}</p>
            <div className="mt-2 flex min-w-0 items-center gap-2.5">
              <span
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
                style={{ backgroundColor: `${item.color}1A`, color: item.color }}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
              </span>
              <p className="min-w-0 truncate font-mono text-xl font-bold leading-tight tabular-nums text-foreground">
                {item.value.prefix && <span className="mr-0.5 text-sm font-semibold text-text-secondary">{item.value.prefix}</span>}
                {item.value.value}
                {/* El espacio va dentro de la unidad (letra chica): se ve angosto y se lee «661,579 kWh» */}
                {item.value.suffix && <span className="font-sans text-sm font-semibold text-text-secondary">{` ${item.value.suffix}`}</span>}
              </p>
            </div>
            {(hasChange || item.note) && (
              <p className="mt-2 flex flex-wrap items-baseline gap-x-1.5 text-[11px] text-text-muted">
                {hasChange ? (
                  <>
                    <DeltaText pct={item.change!.pct} />
                    <span>{item.change!.label}</span>
                  </>
                ) : (
                  item.note
                )}
              </p>
            )}
            {item.action && <div className="mt-auto pt-2">{item.action}</div>}
          </li>
        )
      })}
    </ul>
  )
}
