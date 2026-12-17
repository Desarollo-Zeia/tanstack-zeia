import type { ElectricalPanel, Headquarter } from '@/features/dashboard/types'
import { addDays, parseDateKey, startOfDay, toDateKey, type NetworkMapModel } from '@/features/dashboard/lib/network-map'
import { buildLayerView, type LayerInputs, type NetworkLayerView } from '@/features/dashboard/lib/network-layers'
import { ENERGY_NETWORK_TEXT, type NetworkResourceText } from '@/features/dashboard/lib/network-resource-text'
import {
  buildCompanyLayerView,
  type CompanyCostState,
  type CompanyNetwork,
  type CompanySede,
} from '@/features/dashboard/lib/network-company'
import type { ConsumptionYearlyMonth, ConsumptionYearlyYear } from '../types'
import { formatPeriod } from './yearly-format'

/**
 * El Mapa de Red del Dashboard General: el mismo diagrama, datos y cuentas que el
 * módulo del mapa, para el mes elegido en la gráfica o, sin mes, para el año. En
 * consumo, lo medido en cada tablero y punto; en soles, los cargos de energía de
 * cada sede repartidos por lo que consumió cada uno (`network-cost.ts`). Cada sede
 * va con sus propios ciclos, los mismos que suma el dashboard. Los cargos se piden
 * ciclo por ciclo con sus fechas exactas: así el backend usa la tarifa guardada en
 * cada ciclo, la misma de los totales del gráfico (con otras fechas usaría la
 * tarifa configurada hoy en la sede).
 */

/** Lo mismo que el selector del dashboard: S/ es la capa Costo. */
export type BreakdownLayer = 'consumo' | 'costo'

// ─── Los ciclos de cada sede ────────────────────────────────────────────────

/** Fechas exactas de un ciclo de facturación (YYYY-MM-DD). */
export interface CycleDates {
  start: string
  end: string
}

/** Un tramo de consumo que se pide de una vez (YYYY-MM-DD, inclusivo). */
export interface ConsumptionRange {
  dateAfter: string
  dateBefore: string
}

export interface CycleSede {
  id: number
  name: string
  /** Tableros activos de la sede. */
  panels: ElectricalPanel[]
  /** Sus ciclos, con las fechas exactas aunque el último siga en curso: con ellas se piden los cargos. */
  cycles: CycleDates[]
  /** El consumo que se pide: los ciclos seguidos van juntos y lo que sigue en curso llega hasta hoy. */
  ranges: ConsumptionRange[]
  /** "29 oct – 28 nov"; si el último ciclo sigue en curso, hasta hoy. */
  cycleLabel: string
}

export interface CycleScope {
  sedes: CycleSede[]
  /** Sedes con ciclos pero sin tableros activos: no hay qué dibujar. */
  withoutPanels: string[]
}

interface SedeCycle {
  id: number
  start: string | null
  end: string | null
}

/** Alguna de las sedes a la vista tiene tableros activos: hay red que dibujar. */
export function hasActivePanels(headquarters: Headquarter[], sedeIds: number[]): boolean {
  const wanted = new Set(sedeIds)
  return headquarters.some((h) => wanted.has(h.id) && (h.electrical_panels ?? []).some((p) => p.is_active))
}

/** Los ciclos de un mes: con varias sedes, cada una trae el suyo en `periods`; con una, es el del mes. */
function cyclesOfMonth(month: ConsumptionYearlyMonth | undefined, sedeIds: number[]): SedeCycle[] {
  if (!month?.has_cycle) return []
  const wanted = new Set(sedeIds)
  return month.periods?.length
    ? month.periods
        .filter((p) => wanted.has(p.headquarter_id))
        .map((p) => ({ id: p.headquarter_id, start: p.period_start, end: p.period_end }))
    : sedeIds.map((id) => ({ id, start: month.period_start, end: month.period_end }))
}

const nextDay = (key: string) => toDateKey(addDays(parseDateKey(key)!, 1))

/** Los ciclos seguidos se piden juntos: el consumo de un rango es la suma de sus días. */
function consumptionRanges(cycles: CycleDates[], todayKey: string): ConsumptionRange[] {
  const ranges: ConsumptionRange[] = []
  for (const cycle of cycles) {
    const end = cycle.end < todayKey ? cycle.end : todayKey
    const last = ranges[ranges.length - 1]
    if (last && cycle.start <= nextDay(last.dateBefore)) {
      if (end > last.dateBefore) last.dateBefore = end
    } else {
      ranges.push({ dateAfter: cycle.start, dateBefore: end })
    }
  }
  return ranges
}

/** Las sedes a dibujar con sus ciclos. Los ciclos que todavía no empiezan no entran. */
function buildCycleScope(cycles: SedeCycle[], headquarters: Headquarter[], today: Date): CycleScope {
  const todayKey = toDateKey(startOfDay(today))
  const bySede = new Map<number, CycleDates[]>()
  for (const cycle of cycles) {
    const start = cycle.start ? parseDateKey(cycle.start.slice(0, 10)) : null
    const end = cycle.end ? parseDateKey(cycle.end.slice(0, 10)) : null
    if (!start || !end || start > end) continue
    const dates = { start: toDateKey(start), end: toDateKey(end) }
    if (dates.start > todayKey) continue
    const list = bySede.get(cycle.id) ?? []
    if (!list.some((c) => c.start === dates.start && c.end === dates.end)) list.push(dates)
    bySede.set(cycle.id, list)
  }

  const byId = new Map(headquarters.map((h) => [h.id, h]))
  const scope: CycleScope = { sedes: [], withoutPanels: [] }
  for (const [id, list] of bySede) {
    const hq = byId.get(id)
    if (!hq) continue
    const panels = (hq.electrical_panels ?? []).filter((p) => p.is_active)
    if (panels.length === 0) {
      scope.withoutPanels.push(hq.name)
      continue
    }
    const sorted = [...list].sort((a, b) => a.start.localeCompare(b.start))
    const first = sorted[0]
    const last = sorted[sorted.length - 1]
    const cycleLabel =
      last.end > todayKey ? `${formatPeriod(first.start, todayKey)} (hasta hoy)` : formatPeriod(first.start, last.end)
    scope.sedes.push({ id, name: hq.name, panels, cycles: sorted, ranges: consumptionRanges(sorted, todayKey), cycleLabel })
  }
  return scope
}

/** El mes elegido: cada sede con su ciclo de ese mes. Las sedes sin ciclo ese mes no entran. */
export function monthCycleSedes(
  month: ConsumptionYearlyMonth | undefined,
  sedeIds: number[],
  headquarters: Headquarter[],
  today: Date
): CycleScope {
  return buildCycleScope(cyclesOfMonth(month, sedeIds), headquarters, today)
}

/** El año (sin mes elegido): cada sede con todos sus ciclos del año, los mismos que suma la gráfica. */
export function yearCycleSedes(
  year: ConsumptionYearlyYear | null | undefined,
  sedeIds: number[],
  headquarters: Headquarter[],
  today: Date
): CycleScope {
  const cycles = (year?.months ?? []).flatMap((month) => cyclesOfMonth(month, sedeIds))
  return buildCycleScope(cycles, headquarters, today)
}

// ─── Lo que dibuja el diagrama ──────────────────────────────────────────────

export type MonthNetworkView =
  | {
      /** Varias sedes: arriba las sedes a la vista, una columna por sede y sus tableros debajo. */
      kind: 'company'
      model: NetworkMapModel
      view: NetworkLayerView
      failed: boolean
    }
  | {
      /** Una sede: la sede arriba, una columna por tablero y sus puntos debajo. */
      kind: 'sede'
      sedeId: number
      sedeName: string
      model: NetworkMapModel
      view: NetworkLayerView
      failed: boolean
    }

const NO_POWER: LayerInputs['power'] = { analysis: null, isLoading: false, isError: false }
const NO_UNBALANCE: LayerInputs['unbalance'] = { ranks: [], isLoading: false, isError: false }
const NO_DEVICES: LayerInputs['devicesById'] = new Map()

/** La capa de una sede con sus cargos: lo mismo que pinta su Mapa de Red. */
function sedeLayerView(layer: BreakdownLayer, sede: CompanySede, cost: CompanyCostState, text: NetworkResourceText): NetworkLayerView {
  return buildLayerView(
    layer,
    sede.model,
    {
      power: NO_POWER,
      unbalance: NO_UNBALANCE,
      devicesById: NO_DEVICES,
      singleDay: false,
      cost: {
        sede: cost.bySede.get(sede.id) ?? [],
        isLoading: !cost.bySede.has(sede.id) && !cost.failed.has(sede.id),
        isError: cost.failed.has(sede.id),
      },
    },
    text
  )
}

/** Ningún tablero (o tubería) respondió: no hay red que mostrar. */
function everyPanelFailed(company: CompanyNetwork): boolean {
  const panels = company.sedes.flatMap((s) => s.model.panels)
  return panels.length > 0 && panels.every((p) => p.status === 'error')
}

/**
 * Con una sede, el diagrama de esa sede; con varias, el de todas juntas (como el Mapa de Red).
 * Sin `text`, la red eléctrica; con `WATER_NETWORK_TEXT`, la de agua.
 */
export function buildMonthNetworkView(
  layer: BreakdownLayer,
  company: CompanyNetwork,
  cost: CompanyCostState,
  text: NetworkResourceText = ENERGY_NETWORK_TEXT
): MonthNetworkView {
  const failed = everyPanelFailed(company)
  if (company.sedes.length === 1) {
    const sede = company.sedes[0]
    return { kind: 'sede', sedeId: sede.id, sedeName: sede.name, model: sede.model, view: sedeLayerView(layer, sede, cost, text), failed }
  }
  return { kind: 'company', model: company.model, view: buildCompanyLayerView(layer, company, cost, text), failed }
}
