import type { ConsumptionYearlyMonthBase, ConsumptionYearlyResponse } from '../types'
import { amountIn, findYear, isCurrentCycle, monthOf, type SedeSeries } from './yearly-data'
import { monthName, monthsLabel } from './yearly-format'

/**
 * Comparación entre años: la gráfica «Consumo al año» (una línea por año) y el TOP
 * de inmuebles con mayor variación entre un año y el anterior.
 *
 * Tipo de calendario:
 * - `calendario` (Año Perú): enero a diciembre.
 * - `fiscal` (Año Toronto): 12 meses desde `startMonth`. El año fiscal lleva el
 *   número del año en que termina: con inicio en noviembre, el 2026 va de nov 2025 a oct 2026.
 * Cada mes sigue siendo el mes de fin de sus ciclos (regla del backend); el calendario
 * solo cambia a qué año pertenece cada mes.
 */

export type CalendarKind = 'calendario' | 'fiscal'

export interface CalendarConfig {
  kind: CalendarKind
  /** Mes (1-12) en que empieza el año. Con `calendario`, siempre 1. */
  startMonth: number
}

/** Inicio del Año Toronto (Ciclo fiscal Casa Matriz): noviembre, como el backend. */
export const DEFAULT_FISCAL_START = 11

export const CALENDAR_YEAR: CalendarConfig = { kind: 'calendario', startMonth: 1 }

export function resolveCalendar(kind: CalendarKind | undefined, start: number | null): CalendarConfig {
  if (kind !== 'fiscal') return CALENDAR_YEAR
  const startMonth = start != null && start >= 2 && start <= 12 ? start : DEFAULT_FISCAL_START
  return { kind: 'fiscal', startMonth }
}

/** Los 12 meses (1-12) en el orden del año: [4, 5, …, 12, 1, 2, 3] con inicio en abril. */
export function monthOrder(cal: CalendarConfig): number[] {
  return Array.from({ length: 12 }, (_, i) => ((cal.startMonth - 1 + i) % 12) + 1)
}

/** Año calendario del mes `month` dentro del año `year` del calendario. */
export function calendarYearOf(year: number, month: number, cal: CalendarConfig): number {
  return cal.startMonth > 1 && month >= cal.startMonth ? year - 1 : year
}

/** «2026» o, en el año fiscal, «2025/26». */
export function yearLabel(year: number, cal: CalendarConfig): string {
  return cal.startMonth > 1 ? `${year - 1}/${String(year).slice(-2)}` : String(year)
}

/** «ene–dic 2026» o «abr 2025 – mar 2026». */
export function yearRange(year: number, cal: CalendarConfig): string {
  const order = monthOrder(cal)
  const first = order[0]
  const last = order[11]
  if (cal.startMonth === 1) return `${monthName(first, 'short')}–${monthName(last, 'short')} ${year}`
  return `${monthName(first, 'short')} ${calendarYearOf(year, first, cal)} – ${monthName(last, 'short')} ${calendarYearOf(year, last, cal)}`
}

function monthIn(response: ConsumptionYearlyResponse, year: number, month: number, cal: CalendarConfig) {
  if (response.year_type === 'fiscal') return monthOf(findYear(response, year), month)
  return monthOf(findYear(response, calendarYearOf(year, month, cal)), month)
}

/** Años del calendario con algún ciclo, de menor a mayor. */
export function availableYears(response: ConsumptionYearlyResponse | null | undefined, cal: CalendarConfig): number[] {
  if (!response) return []
  if (response.year_type === 'fiscal') {
    return [...response.available_years]
      .filter((y) => monthOrder(cal).some((m) => monthIn(response, y, m, cal)?.has_cycle))
      .sort((a, b) => a - b)
  }
  const candidates = new Set<number>()
  for (const y of response.available_years) {
    candidates.add(y)
    if (cal.startMonth > 1) candidates.add(y + 1)
  }
  return [...candidates]
    .filter((y) => monthOrder(cal).some((m) => monthIn(response, y, m, cal)?.has_cycle))
    .sort((a, b) => a - b)
}

/** Rótulo de un tramo de meses sin datos en el orden del calendario (Año Perú o Año Toronto). */
export function describeCalendarGap(
  months: number[],
  year: number,
  cal: CalendarConfig,
  today: Date = new Date()
): { long: string; short: string } {
  const label = monthsLabel(months)
  const first = months[0]
  const firstYear = calendarYearOf(year, first, cal)
  const future = firstYear > today.getFullYear() || (firstYear === today.getFullYear() && first > today.getMonth() + 1)
  return future
    ? { long: `Meses por venir · ${label}`, short: `Por venir · ${label}` }
    : { long: `Sin ciclo de facturación · ${label}`, short: `Sin ciclo · ${label}` }
}

/**
 * Años a comparar: los pedidos que existen o, sin pedido, el año que se ve y los dos
 * anteriores (como en el diseño). Siempre al menos uno si hay años.
 */
export function resolveCompareYears(available: number[], requested: number[] | undefined, year: number | null): number[] {
  const valid = (requested ?? []).filter((y) => available.includes(y))
  if (valid.length > 0) return [...new Set(valid)].sort((a, b) => a - b)
  const anchor = year != null && available.includes(year) ? year : available[available.length - 1]
  if (anchor == null) return []
  return available.filter((y) => y <= anchor && y > anchor - 3)
}

/** Lo que mide la gráfica: consumo, monto o monto por unidad (S/ por m³ o por kWh). */
export type CompareMeasure = 'consumo' | 'monto' | 'unitario'

export interface YearLinePoint {
  month: number
  /** Año calendario del mes (para el tooltip: «Abril 2025»). */
  calendarYear: number
  value: number | null
  consumption: number | null
  amount: number | null
  inProgress: boolean
}

function measureOf(month: ConsumptionYearlyMonthBase | undefined, currency: string | null) {
  if (!month?.has_cycle) return { consumption: null, amount: null }
  return { consumption: month.consumption, amount: amountIn(month, currency) }
}

/** Monto por unidad, solo si hay los dos y el consumo no es 0. */
export function unitPrice(amount: number | null, consumption: number | null): number | null {
  return amount != null && consumption != null && consumption > 0 ? amount / consumption : null
}

/** Los 12 puntos de un año, en el orden del calendario. */
export function yearLine(
  response: ConsumptionYearlyResponse,
  year: number,
  cal: CalendarConfig,
  measure: CompareMeasure,
  currency: string | null
): YearLinePoint[] {
  return monthOrder(cal).map((month) => {
    const data = monthIn(response, year, month, cal)
    const { consumption, amount } = measureOf(data, currency)
    const value = measure === 'consumo' ? consumption : measure === 'monto' ? amount : unitPrice(amount, consumption)
    return {
      month,
      calendarYear: data?.calendar_year ?? calendarYearOf(year, month, cal),
      value,
      consumption,
      amount,
      inProgress: isCurrentCycle(data),
    }
  })
}

// ─── TOP de variación entre un año y el anterior ──────────────────────────────

export interface SedeVariationRow {
  id: number
  name: string
  /** Meses (1-12) comparados: con dato y cerrados en los dos años. */
  months: number[]
  current: number
  previous: number
  /** Consumo de este año menos el del anterior. */
  diff: number
  pct: number | null
  /** Lo mismo en `currency`; null si a algún mes comparado le falta el monto. */
  amountDiff: number | null
}

/**
 * Las sedes por la diferencia de consumo entre `year` y el año anterior (en el mes
 * elegido o en los meses que tienen los dos años), de la mayor a la menor en valor
 * absoluto: una baja grande también es una diferencia grande. El ciclo en curso no
 * se compara (va a medias).
 */
export function sedeVariations(input: {
  series: SedeSeries
  sedeIds: number[]
  names: Map<number, string>
  year: number
  month: number | null
  cal: CalendarConfig
  currency: string | null
  /** La serie ya viene agrupada por el año del calendario (respuesta `year_type: fiscal` del backend). */
  fiscalSeries?: boolean
}): SedeVariationRow[] {
  const { series, sedeIds, names, year, month, cal, currency, fiscalSeries = false } = input
  const months = month != null ? [month] : monthOrder(cal)
  const yearOf = (base: number, m: number) => (fiscalSeries ? base : calendarYearOf(base, m, cal))
  const rows: SedeVariationRow[] = []

  for (const id of sedeIds) {
    const years = series.get(id)
    if (!years) continue
    const compared: number[] = []
    let current = 0
    let previous = 0
    let amountCurrent = 0
    let amountPrevious = 0
    let amountsComplete = currency != null
    for (const m of months) {
      const cur = years.get(yearOf(year, m))?.[m - 1]
      const prev = years.get(yearOf(year - 1, m))?.[m - 1]
      if (!cur || !prev || cur.isCurrent || prev.isCurrent) continue
      if (cur.consumption == null || prev.consumption == null) continue
      compared.push(m)
      current += cur.consumption
      previous += prev.consumption
      const a = currency ? cur.amounts[currency] : undefined
      const b = currency ? prev.amounts[currency] : undefined
      if (a == null || b == null) amountsComplete = false
      else {
        amountCurrent += a
        amountPrevious += b
      }
    }
    if (compared.length === 0) continue
    const diff = current - previous
    rows.push({
      id,
      name: names.get(id) ?? `Sede ${id}`,
      months: compared,
      current,
      previous,
      diff,
      pct: previous !== 0 ? (diff / previous) * 100 : null,
      amountDiff: amountsComplete ? amountCurrent - amountPrevious : null,
    })
  }

  return rows.sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff) || a.name.localeCompare(b.name, 'es'))
}
