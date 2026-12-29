import type {
  ConsumptionYearlyMonthBase,
  ConsumptionYearlyResponse,
  ConsumptionYearlyYear,
} from '../types'

/**
 * Cálculos sobre la respuesta de `consumption-yearly`. Reglas del backend que se respetan:
 * - null es "sin dato", nunca 0 (un 0 real sí llega como 0);
 * - las monedas no se suman ni se convierten entre sí;
 * - cada año trae 12 meses y el mes de un ciclo es el de su fecha de fin.
 */

export type YearlyMetric = 'consumo' | 'monto'

interface AmountSource {
  totals_by_currency?: Record<string, number> | null
  total_amount?: number | null
  currency?: string | null
}

/** Montos por moneda. Si `totals_by_currency` viene vacío, usa `total_amount` + `currency`. */
export function amountsOf(source: AmountSource): Record<string, number> {
  const entries = Object.entries(source.totals_by_currency ?? {}).filter(
    ([, amount]) => typeof amount === 'number' && Number.isFinite(amount)
  )
  if (entries.length > 0) return Object.fromEntries(entries)
  if (typeof source.total_amount === 'number' && Number.isFinite(source.total_amount) && source.currency) {
    return { [source.currency]: source.total_amount }
  }
  return {}
}

export function amountIn(source: AmountSource, currency: string | null): number | null {
  if (!currency) return null
  return amountsOf(source)[currency] ?? null
}

/** Montos en monedas distintas a la principal (se muestran aparte, sin convertir). */
export function otherAmounts(source: AmountSource, main: string | null): Array<{ currency: string; amount: number }> {
  return Object.entries(amountsOf(source))
    .filter(([currency]) => currency !== main)
    .map(([currency, amount]) => ({ currency, amount }))
}

/** Moneda principal: la de mayor monto sumando todos los años de todas las respuestas. */
export function pickMainCurrency(responses: Array<ConsumptionYearlyResponse | null | undefined>): string | null {
  const sums = new Map<string, number>()
  for (const response of responses) {
    for (const year of response?.results ?? []) {
      for (const [currency, amount] of Object.entries(amountsOf(year))) {
        sums.set(currency, (sums.get(currency) ?? 0) + amount)
      }
    }
  }
  let best: string | null = null
  let bestSum = -Infinity
  for (const [currency, sum] of sums) {
    if (sum > bestSum) {
      best = currency
      bestSum = sum
    }
  }
  return best
}

export function findYear(
  response: ConsumptionYearlyResponse | null | undefined,
  year: number | null
): ConsumptionYearlyYear | null {
  if (!response || year == null) return null
  return response.results.find((r) => r.year === year) ?? null
}

/**
 * Año a mostrar: el pedido si tiene ciclos; si no, el último hasta el año en curso
 * (un año siguiente con ciclos en curso, como 2027 en diciembre de 2026, no sale primero).
 * Si todos los años disponibles son futuros, el menor de ellos.
 */
export function resolveYear(
  availableYears: number[],
  requested: number | null,
  currentYear: number = new Date().getFullYear()
): number | null {
  if (requested != null && availableYears.includes(requested)) return requested
  if (availableYears.length === 0) return null
  const upToCurrent = availableYears.filter((year) => year <= currentYear)
  return upToCurrent.length > 0 ? Math.max(...upToCurrent) : Math.min(...availableYears)
}

/** Mes `month` (1-12) del año, buscándolo por su número. */
export function monthOf<M extends ConsumptionYearlyMonthBase>(
  year: { months: M[] } | null | undefined,
  month: number
): M | undefined {
  if (!year) return undefined
  return year.months.find((m) => m.month === month) ?? year.months[month - 1]
}

export function monthValue(
  month: ConsumptionYearlyMonthBase | undefined,
  metric: YearlyMetric,
  currency: string | null
): number | null {
  if (!month || !month.has_cycle) return null
  return metric === 'consumo' ? month.consumption : amountIn(month, currency)
}

/** Los 12 valores del año (enero a diciembre), null donde no hay dato. */
export function yearValues(
  year: ConsumptionYearlyYear | null | undefined,
  metric: YearlyMetric,
  currency: string | null
): Array<number | null> {
  return Array.from({ length: 12 }, (_, i) => monthValue(monthOf(year, i + 1), metric, currency))
}

/** Meses del año con ciclo (1-12). */
export function monthsWithCycle(year: ConsumptionYearlyYear | null | undefined): number[] {
  return Array.from({ length: 12 }, (_, i) => i + 1).filter((m) => monthOf(year, m)?.has_cycle)
}

/** Último mes del año con ciclo: es el que muestra el detalle si no se elige otro. */
export function lastMonthWithCycle(year: ConsumptionYearlyYear | null | undefined): number | null {
  const months = monthsWithCycle(year)
  return months.length > 0 ? months[months.length - 1] : null
}

/** Promedio de los meses con dato (los meses sin dato no cuentan como 0). */
export function monthlyAverage(values: Array<number | null>): number | null {
  const present = values.filter((v): v is number => v != null)
  return present.length > 0 ? present.reduce((a, b) => a + b, 0) / present.length : null
}

/**
 * Tramos de meses seguidos sin dato (1-12, inclusive), de al menos `minLength`
 * meses: en la gráfica se rotulan para que el hueco se entienda.
 */
export function emptyMonthRuns(isEmpty: boolean[], minLength = 3): Array<{ start: number; end: number }> {
  const runs: Array<{ start: number; end: number }> = []
  let start: number | null = null
  for (let i = 0; i <= isEmpty.length; i++) {
    if (i < isEmpty.length && isEmpty[i]) {
      start ??= i + 1
      continue
    }
    if (start != null && i + 1 - start >= minLength) runs.push({ start, end: i })
    start = null
  }
  return runs
}

export interface SameMonthsComparison {
  /** Meses (1-12) con dato en los dos años. */
  months: number[]
  current: number | null
  previous: number | null
  diff: number | null
  /** Variación en % sobre el año anterior (null si el anterior es 0 o no hay meses comparables). */
  pct: number | null
}

/**
 * Compara solo los meses con dato en los dos años: un año en curso (ene–sep)
 * se compara con ene–sep del anterior, no con el año completo.
 */
export function compareSameMonths(
  current: Array<number | null>,
  previous: Array<number | null>
): SameMonthsComparison {
  const months: number[] = []
  let currentSum = 0
  let previousSum = 0
  for (let i = 0; i < 12; i++) {
    const c = current[i]
    const p = previous[i]
    if (c == null || p == null) continue
    months.push(i + 1)
    currentSum += c
    previousSum += p
  }
  if (months.length === 0) return { months, current: null, previous: null, diff: null, pct: null }
  const diff = currentSum - previousSum
  return {
    months,
    current: currentSum,
    previous: previousSum,
    diff,
    pct: previousSum !== 0 ? (diff / previousSum) * 100 : null,
  }
}

/** Variación en % entre dos valores (null si falta alguno o el anterior es 0). */
export function percentChange(current: number | null | undefined, previous: number | null | undefined): number | null {
  if (current == null || previous == null || previous === 0) return null
  return ((current - previous) / previous) * 100
}

/** Mes más alto del año, solo si hay al menos `minMonths` meses con dato (con dos meses no dice nada). */
export function peakMonth(values: Array<number | null>, minMonths = 3, monthsOrder?: number[]): number | null {
  const withData = values.flatMap((v, i) => (v != null ? [{ month: monthsOrder?.[i] ?? i + 1, value: v }] : []))
  if (withData.length < minMonths) return null
  const top = withData.reduce((best, item) => (item.value > best.value ? item : best))
  return top.value > 0 ? top.month : null
}

export interface RankedMonth {
  month: number
  value: number
  /** Parte del total del año (0 a 1). */
  share: number
}

/** Los meses con dato de mayor a menor, con la parte del año que es cada uno. */
export function rankMonths(values: Array<number | null>, limit = 3): RankedMonth[] {
  const present = values.flatMap((v, i) => (v != null ? [{ month: i + 1, value: v }] : []))
  const total = present.reduce((acc, m) => acc + m.value, 0)
  return present
    .sort((a, b) => b.value - a.value || a.month - b.month)
    .slice(0, limit)
    .map((m) => ({ ...m, share: total > 0 ? m.value / total : 0 }))
}

/** Motivos por los que el dato de un mes todavía puede cambiar o está incompleto. */
const UNSETTLED_REASONS = new Set(['current_cycle', 'grace_period', 'missing_totals'])

export function isUnsettled(month: ConsumptionYearlyMonthBase | undefined): boolean {
  return !!month?.has_cycle && month.partial_reasons.some((r) => UNSETTLED_REASONS.has(r))
}

/** El mes incluye el ciclo vigente: su valor es lo acumulado hasta hoy, no el mes completo. */
export function isCurrentCycle(month: ConsumptionYearlyMonthBase | undefined): boolean {
  return !!month?.has_cycle && month.partial_reasons.includes('current_cycle')
}

/**
 * Los valores del año sin el mes del ciclo vigente. Ese mes va a medias: compararlo
 * con un mes completo del año anterior, o promediarlo, da una baja que no existe.
 */
export function closedMonths(
  year: ConsumptionYearlyYear | null | undefined,
  values: Array<number | null>
): Array<number | null> {
  return values.map((value, i) => (isCurrentCycle(monthOf(year, i + 1)) ? null : value))
}

// ─── Por sede ─────────────────────────────────────────────────────────────────

export interface SedeMonthValue {
  consumption: number | null
  amounts: Record<string, number>
  isCurrent: boolean
}

/** sede → año → 12 meses (null = la sede no tiene ciclo ese mes). */
export type SedeSeries = Map<number, Map<number, Array<SedeMonthValue | null>>>

/**
 * Datos de cada sede por año y mes. Con varias sedes salen de `periods`; con una
 * sola, el backend no manda `periods` y el mes completo es de esa sede.
 */
export function buildSedeSeries(response: ConsumptionYearlyResponse | null | undefined): SedeSeries {
  const series: SedeSeries = new Map()
  if (!response) return series
  const onlySede = response.headquarter_ids.length === 1 ? response.headquarter_ids[0] : null

  const put = (sedeId: number, year: number, month: number, value: SedeMonthValue) => {
    let years = series.get(sedeId)
    if (!years) {
      years = new Map()
      series.set(sedeId, years)
    }
    let months = years.get(year)
    if (!months) {
      months = Array.from({ length: 12 }, () => null)
      years.set(year, months)
    }
    months[month - 1] = value
  }

  for (const year of response.results) {
    for (const month of year.months) {
      if (month.month < 1 || month.month > 12) continue
      if (onlySede != null) {
        if (month.has_cycle) {
          put(onlySede, year.year, month.month, {
            consumption: month.consumption,
            amounts: amountsOf(month),
            isCurrent: month.partial_reasons.includes('current_cycle'),
          })
        }
        continue
      }
      for (const period of month.periods ?? []) {
        put(period.headquarter_id, year.year, month.month, {
          consumption: period.consumption,
          amounts: amountsOf(period),
          isCurrent: period.is_current,
        })
      }
    }
  }
  return series
}

function sedeMonthValue(
  value: SedeMonthValue | null | undefined,
  metric: YearlyMetric,
  currency: string | null
): number | null {
  if (!value) return null
  if (metric === 'consumo') return value.consumption
  return currency ? (value.amounts[currency] ?? null) : null
}

/** Los 12 valores de una sede; con `closedOnly`, sin el mes de su ciclo vigente (para comparar). */
export function sedeYearValues(
  series: SedeSeries,
  sedeId: number,
  year: number,
  metric: YearlyMetric,
  currency: string | null,
  closedOnly = false
): Array<number | null> {
  const months = series.get(sedeId)?.get(year)
  return Array.from({ length: 12 }, (_, i) =>
    closedOnly && months?.[i]?.isCurrent ? null : sedeMonthValue(months?.[i], metric, currency)
  )
}

// ─── Fechas ───────────────────────────────────────────────────────────────────

/** Último cálculo de los totales del año (el backend los recalcula cada día a las 05:30). */
export function latestCalculatedAt(year: ConsumptionYearlyYear | null | undefined): string | null {
  let latest: string | null = null
  let latestTime = -Infinity
  for (const month of year?.months ?? []) {
    const time = month.totals_calculated_at ? Date.parse(month.totals_calculated_at) : NaN
    if (Number.isFinite(time) && time > latestTime) {
      latest = month.totals_calculated_at
      latestTime = time
    }
  }
  return latest
}
