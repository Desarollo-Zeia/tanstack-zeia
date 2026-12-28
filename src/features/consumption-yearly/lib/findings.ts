import { compareSameMonths, percentChange, sedeYearValues, type SedeSeries, type YearlyMetric } from './yearly-data'
import { formatAmount, formatConsumption, formatPercentChange, monthName } from './yearly-format'

/**
 * «Hallazgos detectados»: frases cortas sobre los inmuebles de un servicio en el año
 * (con un solo inmueble, sobre sus meses), con los datos de `consumption-yearly`.
 * Solo cuentan los meses cerrados: el ciclo en curso va a medias y daría bajas que
 * no existen.
 */

export type FindingTone = 'up' | 'down' | 'neutral'

export interface Finding {
  key: string
  sedeId: number
  sedeName: string
  /** Mes del que habla (1-12), para elegirlo en la gráfica; null si habla del año. */
  month: number | null
  text: string
  /** Subir consumo o gasto es malo (rojo) y bajar, bueno (verde), como en el resto de la página. */
  tone: FindingTone
}

/** Un cambio menor que este (en %) no es un hallazgo. */
const MIN_CHANGE_PCT = 3
/** Con menos meses cerrados no se habla del mes más alto. */
const MIN_MONTHS = 3
/** «El más estable del año» pide medio año de meses cerrados: con tres meses no dice nada. */
const MIN_MONTHS_STABLE = 6

type Months = Array<number | null>

interface SedeYear {
  id: number
  name: string
  consumption: Months
  /** Lo que se compara de un mes al siguiente: el monto o, sin montos, el consumo. */
  steps: Months
  /** Los mismos meses del año anterior, para comparar el consumo con el mismo período. */
  prevConsumption: Months
  /** El último ciclo del año anterior (si es de diciembre, el de enero se compara con él). */
  before: { month: number; value: number } | null
}

interface Step {
  month: number
  previousMonth: number
  /** El mes anterior es del año pasado (enero se compara con diciembre). */
  previousYear: boolean
  diff: number
  pct: number | null
}

function present(values: Months): number[] {
  return values.filter((v): v is number => v != null)
}

function sumOf(values: Months): number {
  return present(values).reduce((a, b) => a + b, 0)
}

/** Desviación estándar sobre el promedio (0 = todos los meses iguales). */
function variation(values: Months): number | null {
  const list = present(values)
  if (list.length < MIN_MONTHS_STABLE) return null
  const mean = list.reduce((a, b) => a + b, 0) / list.length
  if (mean <= 0) return null
  const variance = list.reduce((acc, v) => acc + (v - mean) ** 2, 0) / list.length
  return Math.sqrt(variance) / mean
}

function lastValue(values: Months, monthsOrder: number[]): { month: number; value: number } | null {
  for (let i = monthsOrder.length - 1; i >= 0; i--) {
    const month = monthsOrder[i]
    const value = values[month - 1]
    if (value != null) return { month, value }
  }
  return null
}

/**
 * Cada mes contra el mes anterior, solo si los dos tienen dato: el primero del año,
 * contra el último mes del año pasado. Con un hueco en el medio no se compara (no es
 * «de un mes al siguiente»).
 */
function stepsOf(values: Months, before: SedeYear['before'], monthsOrder: number[]): Step[] {
  const out: Step[] = []
  const lastMonth = monthsOrder[monthsOrder.length - 1]
  monthsOrder.forEach((month, index) => {
    const value = values[month - 1]
    if (value == null) return
    let previous: { month: number; value: number; previousYear: boolean } | null = null
    if (index > 0) {
      const previousMonth = monthsOrder[index - 1]
      const previousValue = values[previousMonth - 1]
      if (previousValue != null) previous = { month: previousMonth, value: previousValue, previousYear: false }
    } else if (before?.month === lastMonth) {
      previous = { month: lastMonth, value: before.value, previousYear: true }
    }
    if (!previous) return
    out.push({
      month,
      previousMonth: previous.month,
      previousYear: previous.previousYear,
      diff: value - previous.value,
      pct: percentChange(value, previous.value),
    })
  })
  return out
}

const isRise = (s: Step) => s.diff > 0 && s.pct != null && s.pct >= MIN_CHANGE_PCT
const isDrop = (s: Step) => s.diff < 0 && s.pct != null && s.pct <= -MIN_CHANGE_PCT

interface Wording {
  unit: string
  /** «facturó» con montos, «consumió» sin ellos. */
  verb: string
  formatStep: (value: number) => string
  prevYear: string
}

/** «Septiembre facturó S/1,000 más que agosto (+25.0%)». */
function stepText(step: Step, w: Wording): string {
  const previous = `${monthName(step.previousMonth)}${step.previousYear ? ` de ${w.prevYear}` : ''}`
  const pct = step.pct != null ? ` (${formatPercentChange(step.pct)})` : ''
  return `${monthName(step.month, 'title')} ${w.verb} ${w.formatStep(Math.abs(step.diff))} ${step.diff > 0 ? 'más' : 'menos'} que ${previous}${pct}`
}

function monthsSpan(months: number[], monthsOrder: number[]): { label: string; contiguous: boolean } {
  const present = monthsOrder.filter((m) => months.includes(m))
  if (present.length === 0) return { label: '', contiguous: false }
  const firstIndex = monthsOrder.indexOf(present[0])
  const lastIndex = monthsOrder.indexOf(present[present.length - 1])
  const contiguous = present.length === lastIndex - firstIndex + 1
  const label =
    present.length === 1
      ? monthName(present[0], 'short')
      : contiguous
        ? `${monthName(present[0], 'short')}–${monthName(present[present.length - 1], 'short')}`
        : `${present.length} meses`
  return { label, contiguous }
}

/** «Consumió 18.0% más que en ene–nov 2025» (solo los meses con dato en los dos años). */
function yearText(pct: number, months: number[], w: Wording, monthsOrder: number[]): string {
  const span = monthsSpan(months, monthsOrder)
  const period = span.contiguous ? `${span.label} ${w.prevYear}` : `los mismos ${months.length} meses de ${w.prevYear}`
  if (Math.abs(pct) < MIN_CHANGE_PCT) return `Consumió casi lo mismo que en ${period} (${formatPercentChange(pct)})`
  return `Consumió ${Math.abs(pct).toFixed(1)}% ${pct > 0 ? 'más' : 'menos'} que en ${period}`
}

/** Varios inmuebles: cuál consume más, cuál subió más de un mes a otro y contra el año pasado, cuál es el más estable. */
function acrossSedes(sedes: SedeYear[], w: Wording, monthsOrder: number[]): Finding[] {
  const out: Finding[] = []
  const base = (s: SedeYear) => ({ sedeId: s.id, sedeName: s.name })

  const totals = sedes.map((s) => ({ sede: s, total: sumOf(s.consumption) })).filter((t) => t.total > 0)
  const grand = totals.reduce((acc, t) => acc + t.total, 0)
  const top = [...totals].sort((a, b) => b.total - a.total)[0]
  if (top && totals.length > 1) {
    out.push({
      ...base(top.sede),
      key: 'mayor-consumo',
      month: null,
      text: `Es el inmueble con mayor consumo: ${formatConsumption(top.total, w.unit)}, el ${Math.round((top.total / grand) * 100)}% del total`,
      tone: 'neutral',
    })
  }

  const rise = sedes
    .flatMap((s) => stepsOf(s.steps, s.before, monthsOrder).filter(isRise).map((step) => ({ sede: s, step })))
    .sort((a, b) => b.step.diff - a.step.diff)[0]
  if (rise) out.push({ ...base(rise.sede), key: 'mayor-alza', month: rise.step.month, text: stepText(rise.step, w), tone: 'up' })

  const vsPrevious = sedes.flatMap((s) => {
    const cmp = compareSameMonths(s.consumption, s.prevConsumption)
    return cmp.pct != null ? [{ sede: s, pct: cmp.pct, months: cmp.months }] : []
  })
  const up = [...vsPrevious].sort((a, b) => b.pct - a.pct)[0]
  if (up && up.pct >= MIN_CHANGE_PCT) {
    out.push({ ...base(up.sede), key: 'sube-vs-anterior', month: null, text: yearText(up.pct, up.months, w, monthsOrder), tone: 'up' })
  }
  const down = [...vsPrevious].sort((a, b) => a.pct - b.pct)[0]
  if (down && down.pct <= -MIN_CHANGE_PCT) {
    out.push({ ...base(down.sede), key: 'baja-vs-anterior', month: null, text: yearText(down.pct, down.months, w, monthsOrder), tone: 'down' })
  }

  // «Más estable» solo dice algo si hay con quién comparar.
  const stable = sedes
    .flatMap((s) => {
      const v = variation(s.consumption)
      return v != null ? [{ sede: s, v }] : []
    })
    .sort((a, b) => a.v - b.v)
  if (stable.length > 1) {
    out.push({
      ...base(stable[0].sede),
      key: 'mas-estable',
      month: null,
      text: `Es el inmueble con el consumo más estable del año: sus meses varían ±${Math.max(1, Math.round(stable[0].v * 100))}%`,
      tone: 'neutral',
    })
  }
  return out
}

/** Un inmueble: su mes más alto, la mayor alza y la mayor baja de un mes al siguiente, y contra el año pasado. */
function withinSede(sede: SedeYear, w: Wording, monthsOrder: number[]): Finding[] {
  const out: Finding[] = []
  const base = { sedeId: sede.id, sedeName: sede.name }

  const months = monthsOrder.flatMap((month) => {
    const value = sede.consumption[month - 1]
    return value != null ? [{ month, value }] : []
  })
  const yearTotal = sumOf(sede.consumption)
  if (months.length >= MIN_MONTHS && yearTotal > 0) {
    const peak = months.reduce((best, m) => (m.value > best.value ? m : best))
    out.push({
      ...base,
      key: 'mes-mas-alto',
      month: peak.month,
      text: `${monthName(peak.month, 'title')} fue el mes de mayor consumo: ${formatConsumption(peak.value, w.unit)}, el ${Math.round((peak.value / yearTotal) * 100)}% del año`,
      tone: 'neutral',
    })
  }

  const steps = stepsOf(sede.steps, sede.before, monthsOrder)
  const rise = steps.filter(isRise).sort((a, b) => b.diff - a.diff)[0]
  if (rise) out.push({ ...base, key: 'mayor-alza', month: rise.month, text: stepText(rise, w), tone: 'up' })
  const drop = steps.filter(isDrop).sort((a, b) => a.diff - b.diff)[0]
  if (drop) out.push({ ...base, key: 'mayor-baja', month: drop.month, text: stepText(drop, w), tone: 'down' })

  const cmp = compareSameMonths(sede.consumption, sede.prevConsumption)
  if (cmp.pct != null) {
    const tone: FindingTone = Math.abs(cmp.pct) < MIN_CHANGE_PCT ? 'neutral' : cmp.pct > 0 ? 'up' : 'down'
    out.push({ ...base, key: 'vs-anterior', month: null, text: yearText(cmp.pct, cmp.months, w, monthsOrder), tone })
  }
  return out
}

/**
 * Hallazgos de un servicio en el año. Con dos o más inmuebles con datos, compara los
 * inmuebles; con uno, habla de sus meses. Los cambios de un mes al siguiente se
 * dicen en plata («facturó S/1,000 más»); sin montos en `currency`, en consumo.
 */
export function detectFindings(input: {
  series: SedeSeries
  sedeIds: number[]
  names: Map<number, string>
  year: number
  currency: string | null
  unit: string
  limit?: number
  /** Orden cronológico de los meses (Año Perú: 1–12; Año Toronto: 11–10). */
  monthsOrder?: number[]
  /** Rótulo del año anterior para los textos («2025» o «2024/25»). */
  prevYearLabel?: string
}): Finding[] {
  const { series, sedeIds, names, year, currency, unit, limit = 5, monthsOrder, prevYearLabel } = input
  const order = monthsOrder ?? Array.from({ length: 12 }, (_, i) => i + 1)
  const stepMetric: YearlyMetric = currency ? 'monto' : 'consumo'
  const sedes = sedeIds.flatMap((id): SedeYear[] => {
    const consumption = sedeYearValues(series, id, year, 'consumo', null, true)
    const steps = sedeYearValues(series, id, year, stepMetric, currency, true)
    if (present(consumption).length === 0 && present(steps).length === 0) return []
    return [
      {
        id,
        name: names.get(id) ?? `Sede ${id}`,
        consumption,
        steps,
        prevConsumption: sedeYearValues(series, id, year - 1, 'consumo', null),
        before: lastValue(sedeYearValues(series, id, year - 1, stepMetric, currency), order),
      },
    ]
  })
  const wording: Wording = {
    unit,
    verb: currency ? 'facturó' : 'consumió',
    formatStep: (value) => (currency ? formatAmount(value, currency) : formatConsumption(value, unit)),
    prevYear: prevYearLabel ?? String(year - 1),
  }
  const findings =
    sedes.length > 1 ? acrossSedes(sedes, wording, order) : sedes.length === 1 ? withinSede(sedes[0], wording, order) : []
  return findings.slice(0, limit)
}
