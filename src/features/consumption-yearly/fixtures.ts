/**
 * Respuestas de ejemplo de `consumption-yearly` para los tests (no se usa en la app).
 * Arman la forma completa del backend (12 meses por año, null cuando no hay dato)
 * a partir de unos pocos meses, siguiendo los ejemplos de CONSUMPTION_YEARLY_API.md.
 */
import type {
  ConsumptionYearlyMonth,
  ConsumptionYearlyPeriod,
  ConsumptionYearlyResponse,
  ConsumptionYearlyYear,
  Resource,
  YearType,
} from './types'

export interface PeriodInput {
  id: number
  name?: string
  consumption: number | null
  amount?: number | null
  currency?: string
  isCurrent?: boolean
  start?: string
  end?: string
}

export interface MonthInput {
  consumption: number | null
  /** Monto en `currency` (PEN por defecto). */
  amount?: number | null
  /** Montos en varias monedas; reemplaza a `amount`. */
  amounts?: Record<string, number>
  currency?: string
  reasons?: string[]
  start?: string
  end?: string
  calculatedAt?: string
  /** Tarifa unitaria (energía: activa por kWh; agua: potable por m³). */
  rate?: number | null
  periods?: PeriodInput[]
}

const pad = (n: number) => String(n).padStart(2, '0')

function lastDay(year: number, month: number) {
  return new Date(year, month, 0).getDate()
}

function totalsFrom(amount: number | null | undefined, currency: string, amounts?: Record<string, number>) {
  if (amounts) return { ...amounts }
  return amount != null ? { [currency]: amount } : {}
}

function singleCurrency(totals: Record<string, number>) {
  const entries = Object.entries(totals)
  return entries.length === 1 ? { currency: entries[0][0], amount: entries[0][1] } : null
}

const SYMBOLS: Record<string, string> = { PEN: 'S/', USD: '$' }

function emptyMonth(month: number, selected: number, resource: Resource): ConsumptionYearlyMonth {
  const base = {
    month,
    has_cycle: false,
    has_totals: false,
    consumption: null,
    total_amount: null,
    currency: null,
    currency_symbol: null,
    totals_by_currency: {},
    coverage: { selected_headquarters: selected, headquarters_with_cycle: 0, headquarters_with_totals: 0 },
    is_partial: false,
    partial_reasons: [],
    period_start: null,
    period_end: null,
    totals_period_end: null,
    totals_calculated_at: null,
  }
  return resource === 'water'
    ? { ...base, potable_rate: null, potable_rate_currency: null }
    : { ...base, active_energy_rate: null, active_energy_rate_currency: null, active_energy_rate_unit: null }
}

function toPeriod(year: number, month: number, input: PeriodInput): ConsumptionYearlyPeriod {
  const currency = input.currency ?? 'PEN'
  const totals = totalsFrom(input.amount, currency)
  return {
    headquarter_id: input.id,
    headquarter_name: input.name ?? `Sede ${input.id}`,
    billing_cycle_id: input.id * 1000 + month,
    period_start: input.start ?? `${year}-${pad(month)}-01`,
    period_end: input.end ?? `${year}-${pad(month)}-${pad(lastDay(year, month))}`,
    is_current: input.isCurrent ?? false,
    consumption: input.consumption,
    total_amount: input.amount ?? null,
    currency: input.amount != null ? currency : null,
    totals_by_currency: totals,
  }
}

function filledMonth(
  year: number,
  month: number,
  input: MonthInput,
  selected: number,
  resource: Resource
): ConsumptionYearlyMonth {
  const currency = input.currency ?? 'PEN'
  const totals = totalsFrom(input.amount, currency, input.amounts)
  const single = singleCurrency(totals)
  const reasons = input.reasons ?? []
  const periods = input.periods?.map((p) => toPeriod(year, month, p))
  const withCycle = periods ? periods.length : 1
  const withTotals = periods
    ? periods.filter((p) => p.consumption != null && Object.keys(p.totals_by_currency).length > 0).length
    : input.consumption != null && Object.keys(totals).length > 0
      ? 1
      : 0
  const month0 = emptyMonth(month, selected, resource)
  const rate = selected === 1 ? (input.rate ?? null) : null
  return {
    ...month0,
    has_cycle: true,
    has_totals: withTotals === withCycle && input.consumption != null,
    consumption: input.consumption,
    total_amount: single?.amount ?? null,
    currency: single?.currency ?? null,
    currency_symbol: single ? (SYMBOLS[single.currency] ?? single.currency) : null,
    totals_by_currency: totals,
    coverage: { selected_headquarters: selected, headquarters_with_cycle: withCycle, headquarters_with_totals: withTotals },
    is_partial: reasons.length > 0,
    partial_reasons: reasons,
    period_start: input.start ?? `${year}-${pad(month)}-01`,
    period_end: input.end ?? `${year}-${pad(month)}-${pad(lastDay(year, month))}`,
    totals_period_end: input.end ?? `${year}-${pad(month)}-${pad(lastDay(year, month))}`,
    totals_calculated_at: input.calculatedAt ?? `${year}-${pad(month)}-${pad(lastDay(year, month))}T05:30:00-05:00`,
    ...(periods ? { periods } : {}),
    ...(resource === 'water'
      ? { potable_rate: rate, potable_rate_currency: rate != null ? currency : null }
      : {
          active_energy_rate: rate,
          active_energy_rate_currency: rate != null ? currency : null,
          active_energy_rate_unit: rate != null ? ('kWh' as const) : null,
        }),
  }
}

export interface YearInput {
  year: number
  months: Partial<Record<number, MonthInput>>
  /** Motivos de parcialidad del año; si se omite se calculan como el backend (faltan meses / año en curso). */
  reasons?: string[]
}

export function buildYear(input: YearInput, selected = 1, resource: Resource = 'energy'): ConsumptionYearlyYear {
  const months = Array.from({ length: 12 }, (_, i) => {
    const month = i + 1
    const data = input.months[month]
    return data ? filledMonth(input.year, month, data, selected, resource) : emptyMonth(month, selected, resource)
  })
  const withConsumption = months.filter((m) => m.consumption != null)
  const totals: Record<string, number> = {}
  for (const m of months) {
    for (const [currency, amount] of Object.entries(m.totals_by_currency)) {
      totals[currency] = (totals[currency] ?? 0) + amount
    }
  }
  const single = singleCurrency(totals)
  const monthsWithCycle = months.filter((m) => m.has_cycle).length
  const monthReasons = [...new Set(months.flatMap((m) => m.partial_reasons))]
  const reasons = input.reasons ?? [...monthReasons, ...(monthsWithCycle < 12 ? ['missing_months'] : [])]
  return {
    year: input.year,
    consumption: withConsumption.length > 0 ? withConsumption.reduce((sum, m) => sum + (m.consumption ?? 0), 0) : null,
    total_amount: single?.amount ?? null,
    currency: single?.currency ?? null,
    currency_symbol: single ? (SYMBOLS[single.currency] ?? single.currency) : null,
    totals_by_currency: totals,
    months_with_cycle: monthsWithCycle,
    is_partial: reasons.length > 0,
    partial_reasons: reasons,
    months,
  }
}

export function buildResponse(input: {
  headquarterIds: number[]
  years: YearInput[]
  resource?: Resource
  enterpriseId?: number
  yearType?: YearType
}): ConsumptionYearlyResponse {
  const resource = input.resource ?? 'energy'
  const selected = input.headquarterIds.length
  const yearType = input.yearType ?? 'calendar'
  const results = input.years
    .map((y) => {
      const built = buildYear(y, selected, resource)
      if (yearType !== 'fiscal') return built
      const months = [...built.months]
        .map((m) => ({ ...m, calendar_year: m.month >= 11 ? y.year - 1 : y.year }))
        .sort((a, b) => ((a.month - 11 + 12) % 12) - ((b.month - 11 + 12) % 12))
        .map((m, i) => ({ ...m, fiscal_month: i + 1 }))
      return { ...built, period_start: `${y.year - 1}-11-01`, period_end: `${y.year}-10-31`, months }
    })
    .sort((a, b) => a.year - b.year)
  return {
    enterprise_id: input.enterpriseId ?? 34,
    headquarter_ids: input.headquarterIds,
    unit: resource === 'water' ? 'm³' : 'kWh',
    year_type: yearType,
    available_years: results.map((r) => r.year),
    results,
  }
}
