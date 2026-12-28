import type { ConsumptionYearlyMonth, ConsumptionYearlyYear } from '../types'
import {
  amountIn,
  amountsOf,
  compareSameMonths,
  isCurrentCycle,
  monthOf,
  percentChange,
  sedeYearValues,
  type SedeSeries,
  type YearlyMetric,
} from './yearly-data'

/**
 * Cada sede (el TOP de inmuebles) o cada ciclo de una sede (la distribución del
 * año), con los datos de `consumption-yearly` y nada más (sin `billing-calculate`
 * ni `consumption-distribution`, que tardaban demasiado).
 */

// ─── Varias sedes: una fila por sede ──────────────────────────────────────────

/** Un servicio de las filas (luz o agua), con su serie por sede. */
export interface SedeSource {
  key: string
  label: string
  color: string
  series: SedeSeries
}

export interface SedeBreakdownRow {
  id: number
  name: string
  /** Lo de cada servicio, en el orden de las fuentes (null = sin ciclo en el período). */
  values: Array<number | null>
  total: number
  /** Parte del total de todas las sedes (0 a 1). */
  share: number
  /** Variación en % frente a los mismos meses del año anterior, sin el ciclo en curso. */
  change: number | null
}

function sumValues(values: Array<number | null>): number | null {
  const present = values.filter((v): v is number => v != null)
  return present.length > 0 ? present.reduce((a, b) => a + b, 0) : null
}

/** Solo el mes elegido; sin mes, los 12. */
function limitTo(values: Array<number | null>, month: number | null): Array<number | null> {
  return month == null ? values : values.map((v, i) => (i === month - 1 ? v : null))
}

function addSeries(a: Array<number | null>, b: Array<number | null>): Array<number | null> {
  return a.map((v, i) => (v == null && b[i] == null ? null : (v ?? 0) + (b[i] ?? 0)))
}

const EMPTY: Array<number | null> = Array(12).fill(null)

/**
 * Cada sede con lo de cada servicio en el año (o en el mes elegido), de la más alta
 * a la más baja. Las sedes sin ciclo en ese período no aparecen.
 * Con `monto` las fuentes se suman en `currency`; con `consumo`, pasar una sola
 * fuente (kWh y m³ no se suman).
 */
export function rankSedes(input: {
  sources: SedeSource[]
  sedeIds: number[]
  names: Map<number, string>
  year: number
  month: number | null
  metric: YearlyMetric
  currency: string | null
}): SedeBreakdownRow[] {
  const { sources, sedeIds, names, year, month, metric, currency } = input
  const rows: Array<Omit<SedeBreakdownRow, 'share'>> = []

  for (const id of sedeIds) {
    const values = sources.map((s) => sumValues(limitTo(sedeYearValues(s.series, id, year, metric, currency), month)))
    const total = sumValues(values)
    if (total == null) continue
    const closed = sources.reduce(
      (acc, s) => addSeries(acc, limitTo(sedeYearValues(s.series, id, year, metric, currency, true), month)),
      EMPTY
    )
    const previous = sources.reduce(
      (acc, s) => addSeries(acc, limitTo(sedeYearValues(s.series, id, year - 1, metric, currency), month)),
      EMPTY
    )
    const cmp = compareSameMonths(closed, previous)
    rows.push({ id, name: names.get(id) ?? `Sede ${id}`, values, total, change: cmp.months.length > 0 ? cmp.pct : null })
  }

  const grand = rows.reduce((acc, r) => acc + r.total, 0)
  return rows
    .map((r) => ({ ...r, share: grand > 0 ? r.total / grand : 0 }))
    .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name))
}

/** Una sede del TOP de inmuebles: lo que la ordena y las dos cifras que se muestran. */
export interface TopSedeRow {
  id: number
  name: string
  /** Lo que ordena: el monto en `currency` o el consumo. */
  total: number
  consumption: number | null
  amount: number | null
  /** Parte del total de las sedes (0 a 1). */
  share: number
  /** Variación en % frente a los mismos meses del año anterior, sin el ciclo en curso. */
  change: number | null
}

/**
 * Las sedes de un servicio, de la más alta a la más baja en el año (o en el mes
 * elegido), con su consumo y su monto: el TOP de inmuebles. Ordena por `metric`.
 */
export function topSedes(input: {
  series: SedeSeries
  sedeIds: number[]
  names: Map<number, string>
  year: number
  month: number | null
  metric: YearlyMetric
  currency: string | null
}): TopSedeRow[] {
  const { series, sedeIds, names, year, month, metric, currency } = input
  const rows = rankSedes({ sources: [{ key: 'top', label: '', color: '', series }], sedeIds, names, year, month, metric, currency })
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    total: row.total,
    consumption: sumValues(limitTo(sedeYearValues(series, row.id, year, 'consumo', null), month)),
    amount: currency ? sumValues(limitTo(sedeYearValues(series, row.id, year, 'monto', currency), month)) : null,
    share: row.share,
    change: row.change,
  }))
}

/** La diferencia entre la primera y la última sede, en una frase: «A gastó 3.2× lo de B». */
export function describeSedeGap(rows: Array<Pick<SedeBreakdownRow, 'name' | 'total' | 'share'>>, metric: YearlyMetric): string | null {
  if (rows.length < 2) return null
  const top = rows[0]
  const last = rows[rows.length - 1]
  const verb = metric === 'monto' ? 'gastó' : 'consumió'
  const share = `${top.name} es el ${Math.round(top.share * 100)}% del total`
  if (last.total <= 0) return share
  const ratio = top.total / last.total
  if (ratio < 1.05) return `${share} · las sedes van parejas`
  return `${share} · ${verb} ${ratio.toLocaleString('es-PE', { maximumFractionDigits: 1 })}× lo de ${last.name}`
}

// ─── Una sede: una fila por ciclo ─────────────────────────────────────────────

export interface CycleRow {
  month: number
  data: ConsumptionYearlyMonth
  consumption: number | null
  /** Todos los montos del ciclo, por moneda (no se convierten). */
  amounts: Record<string, number>
  /**
   * Lo que se compara: el consumo, o el monto en `currency` (si el ciclo no tiene
   * monto en esa moneda pero sí en una sola otra, en esa).
   */
  value: number | null
  /** Moneda de `value` (null en consumo). Solo se comparan ciclos con la misma. */
  valueCurrency: string | null
  /** Tarifa unitaria del ciclo (energía activa o agua potable). */
  rate: { value: number; currency: string | null; unit: string } | null
  /** Contra el ciclo anterior (el mes anterior con ciclo); null con el ciclo en curso. */
  diffPrevious: number | null
  pctPrevious: number | null
  /** Contra el mismo mes del año anterior (null con el ciclo en curso: va a medias). */
  pctYearAgo: number | null
  inProgress: boolean
}

function rateOf(month: ConsumptionYearlyMonth, unit: string): CycleRow['rate'] {
  if ('active_energy_rate' in month && month.active_energy_rate != null) {
    return { value: month.active_energy_rate, currency: month.active_energy_rate_currency, unit: month.active_energy_rate_unit ?? unit }
  }
  if ('potable_rate' in month && month.potable_rate != null) {
    return { value: month.potable_rate, currency: month.potable_rate_currency, unit }
  }
  return null
}

/**
 * Los ciclos del año de una sede, del más reciente al más antiguo, con la
 * diferencia contra el ciclo anterior y contra el mismo mes del año pasado.
 */
export function cycleRows(input: {
  yearData: ConsumptionYearlyYear | null | undefined
  /** El año anterior: da el ciclo anterior de enero y el mismo mes de hace un año. */
  prevYearData: ConsumptionYearlyYear | null | undefined
  metric: YearlyMetric
  currency: string | null
  unit: string
  /** Orden cronológico de los meses (Año Perú: 1–12; Año Toronto: 11–10). */
  monthsOrder?: number[]
}): CycleRow[] {
  const { yearData, prevYearData, metric, currency, unit, monthsOrder } = input
  if (!yearData) return []
  const order = monthsOrder ?? Array.from({ length: 12 }, (_, i) => i + 1)
  const valueOf = (m: ConsumptionYearlyMonth | undefined): { value: number | null; currency: string | null } => {
    if (!m?.has_cycle) return { value: null, currency: null }
    if (metric === 'consumo') return { value: m.consumption, currency: null }
    const main = amountIn(m, currency)
    if (main != null) return { value: main, currency }
    const own = Object.entries(amountsOf(m))
    return own.length === 1 ? { value: own[0][1], currency: own[0][0] } : { value: null, currency: null }
  }
  // Ciclos en monedas distintas no se comparan (las monedas no se convierten).
  const comparable = (a: { value: number | null; currency: string | null }, b: { value: number | null; currency: string | null }) =>
    a.value != null && b.value != null && a.currency === b.currency

  // El ciclo anterior al primer mes es el último del año pasado.
  let previous: { value: number | null; currency: string | null } = { value: null, currency: null }
  for (const m of [...order].reverse()) {
    const month = monthOf(prevYearData, m)
    if (month?.has_cycle) {
      previous = valueOf(month)
      break
    }
  }

  const rows: CycleRow[] = []
  for (const m of order) {
    const data = monthOf(yearData, m)
    if (!data?.has_cycle) continue
    const current = valueOf(data)
    const inProgress = isCurrentCycle(data)
    const yearAgo = valueOf(monthOf(prevYearData, m))
    // El ciclo en curso va a medias: no se compara (daría una baja que no existe).
    const vsPrevious = !inProgress && comparable(current, previous)
    rows.push({
      month: m,
      data,
      consumption: data.consumption,
      amounts: amountsOf(data),
      value: current.value,
      valueCurrency: current.currency,
      rate: rateOf(data, unit),
      diffPrevious: vsPrevious ? current.value! - previous.value! : null,
      pctPrevious: vsPrevious ? percentChange(current.value, previous.value) : null,
      pctYearAgo: !inProgress && comparable(current, yearAgo) ? percentChange(current.value, yearAgo.value) : null,
      inProgress,
    })
    previous = current
  }
  return rows.reverse()
}

// ─── Montos en otra moneda ───────────────────────────────────────────────────

/** Montos de un año en una moneda distinta a la principal, con sus meses: «S/1,764 · mar–oct». */
export interface OtherCurrencyAmount {
  currency: string
  amount: number
  months: number[]
}

export function otherCurrencyAmounts(year: ConsumptionYearlyYear | null | undefined, main: string | null): OtherCurrencyAmount[] {
  if (!year) return []
  const byCurrency = new Map<string, OtherCurrencyAmount>()
  for (const month of year.months) {
    if (!month.has_cycle) continue
    for (const [currency, amount] of Object.entries(amountsOf(month))) {
      if (currency === main) continue
      const entry = byCurrency.get(currency) ?? { currency, amount: 0, months: [] }
      entry.amount += amount
      entry.months.push(month.month)
      byCurrency.set(currency, entry)
    }
  }
  return [...byCurrency.values()]
}

/** Meses con ciclo cuyo monto no está en la moneda principal (no se dibujan en S/ ni se suman). */
export function monthsInOtherCurrency(year: ConsumptionYearlyYear | null | undefined, currency: string | null): number[] {
  if (!year || !currency) return []
  return year.months
    .filter((m) => m.has_cycle && amountIn(m, currency) == null && Object.keys(amountsOf(m)).length > 0)
    .map((m) => m.month)
}
