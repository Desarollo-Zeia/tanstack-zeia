import type { ReactNode } from 'react'
import { DetailRow } from '@/features/dashboard/components/network-map-ui'
import type { ConsumptionYearlyMonth, Resource } from '../types'
import { amountIn, isCurrentCycle, percentChange, type YearlyMetric } from '../lib/yearly-data'
import { RESOURCE_META, formatAmount, formatConsumption, formatPeriod, monthName } from '../lib/yearly-format'
import { DeltaText, DetailBlock, DetailCard, StatusTags } from './year-ui'

export interface GeneralMonthResource {
  resource: Resource
  unit: string
  currency: string | null
  data: ConsumptionYearlyMonth | undefined
  /** Mismo mes del año anterior. */
  previous: ConsumptionYearlyMonth | undefined
}

interface GeneralMonthDetailProps {
  year: number
  month: number
  resources: GeneralMonthResource[]
  metric: YearlyMetric
  /** Moneda en la que se suman luz y agua (null: no se pueden sumar). */
  commonCurrency: string | null
  onMonthChange: (month: number) => void
  /** Enlace al detalle de un servicio en ese ciclo (la luz → sus tableros en el Mapa de Red). */
  resourceAction?: (resource: Resource, month: ConsumptionYearlyMonth) => ReactNode
  className?: string
}

function amountOf(month: ConsumptionYearlyMonth | undefined, currency: string | null): number | null {
  return month?.has_cycle ? amountIn(month, currency) : null
}

/** Luz y agua de un mes: el gasto de los dos, cada servicio con su ciclo y el mismo mes del año anterior. */
export function GeneralMonthDetail({
  year,
  month,
  resources,
  metric,
  commonCurrency,
  onMonthChange,
  resourceAction,
  className,
}: GeneralMonthDetailProps) {
  // Gasto del mes sumando los servicios que tienen monto en la moneda común.
  const amounts = resources.map((r) => amountOf(r.data, commonCurrency))
  const previousAmounts = resources.map((r) => amountOf(r.previous, commonCurrency))
  const monthTotal = amounts.some((a) => a != null) ? amounts.reduce<number>((acc, a) => acc + (a ?? 0), 0) : null
  const comparable = amounts.every((a, i) => (a == null) === (previousAmounts[i] == null)) && previousAmounts.some((a) => a != null)
  const previousTotal = comparable ? previousAmounts.reduce<number>((acc, a) => acc + (a ?? 0), 0) : null
  const showTotal = resources.length > 1 && commonCurrency != null && monthTotal != null
  // Con un ciclo vigente el mes va a medias: sin % frente al año anterior.
  const inProgress = resources.some((r) => isCurrentCycle(r.data))

  return (
    <DetailCard
      eyebrow="Detalle del mes"
      title={`${monthName(month, 'title')} ${year}`}
      color="#4D5A63"
      onPrevious={month > 1 ? () => onMonthChange(month - 1) : undefined}
      onNext={month < 12 ? () => onMonthChange(month + 1) : undefined}
      className={className}
    >
      {showTotal && (
        <div>
          <p className="label-executive">Gasto del mes</p>
          <p className="mt-1 font-mono text-3xl font-bold tabular-nums tracking-tight text-foreground">
            {formatAmount(monthTotal, commonCurrency)}
          </p>
          <p className="mt-1 flex flex-wrap items-center gap-x-1.5 text-xs text-text-muted">
            {previousTotal != null ? (
              <>
                {!inProgress && <DeltaText pct={percentChange(monthTotal, previousTotal)} />}
                <span>
                  vs {monthName(month)} {year - 1} ({formatAmount(previousTotal, commonCurrency)})
                </span>
              </>
            ) : (
              <span>Luz y agua juntas</span>
            )}
          </p>
        </div>
      )}

      {resources.map((r) => {
        const meta = RESOURCE_META[r.resource]
        const amount = amountOf(r.data, r.currency)
        const previousAmount = amountOf(r.previous, r.currency)
        const consumption = r.data?.has_cycle ? r.data.consumption : null
        const previousConsumption = r.previous?.has_cycle ? r.previous.consumption : null
        const change =
          metric === 'monto' ? percentChange(amount, previousAmount) : percentChange(consumption, previousConsumption)
        return (
          <DetailBlock key={r.resource} label={meta.label}>
            {!r.data?.has_cycle ? (
              <p className="text-sm text-text-muted">Sin ciclo de facturación este mes.</p>
            ) : (
              <div className="space-y-3">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="font-mono text-2xl font-bold tabular-nums tracking-tight" style={{ color: meta.color }}>
                    {metric === 'monto' ? formatAmount(amount, r.currency) : formatConsumption(consumption, r.unit)}
                  </span>
                  <span className="font-mono text-sm tabular-nums text-text-secondary">
                    {metric === 'monto' ? formatConsumption(consumption, r.unit) : formatAmount(amount, r.currency)}
                  </span>
                </div>
                <dl className="space-y-2 text-sm">
                  <DetailRow label="Ciclo" value={formatPeriod(r.data.period_start, r.data.period_end)} />
                  <div className="flex items-start justify-between gap-4">
                    <dt className="text-text-muted">
                      {monthName(month, 'title')} {year - 1}
                    </dt>
                    <dd className="text-right">
                      {(metric === 'monto' ? previousAmount : previousConsumption) == null ? (
                        <span className="text-text-muted">Sin ciclo</span>
                      ) : (
                        <>
                          <span className="font-mono font-medium tabular-nums text-foreground">
                            {metric === 'monto'
                              ? formatAmount(previousAmount, r.currency)
                              : formatConsumption(previousConsumption, r.unit)}
                          </span>
                          {!isCurrentCycle(r.data) && <DeltaText pct={change} className="ml-2 text-xs" />}
                        </>
                      )}
                    </dd>
                  </div>
                </dl>
                <StatusTags reasons={r.data.partial_reasons} />
                {resourceAction?.(r.resource, r.data)}
              </div>
            )}
          </DetailBlock>
        )
      })}
    </DetailCard>
  )
}
