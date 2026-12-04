import { cachedFetch, composedRangeFetch } from '@/lib/persistent-cache'
import { fetchBillingCalculate } from '../api/billing-calculate'
import { fetchConsumptionDistribution } from '../api/consumption'
import { fetchMostThreeUnbalanced } from '../api/most-three-unbalanced'
import { fetchPowerGraph } from '../api/power-graph'
import { fetchReadingsGraphEspecific } from '../api/readings-graph-especific'
import type {
  ConsumptionDistributionResponse,
  ConsumptionResult,
  MostThreeUnbalancedResponse,
  PowerGraphResponse,
  ReadingsGraphEspecificResponse,
} from '../types'
import { scheduleMapRequest, type RequestPriority } from './map-request-queue'
import { extractEnergyCharges, mergeEnergyCharges, type EnergyCharges } from './network-cost'
import { addDays, parseDateKey, toDateKey } from './network-map'

/**
 * Carga de datos del Mapa de Red por partes, para no volver a pedir lo que ya
 * no cambia:
 *
 * - **Hoy**: siempre se pide (cambia minuto a minuto).
 * - **Días recientes** (ayer y anteayer): pueden recibir lecturas atrasadas;
 *   se guardan en el navegador `RECENT_TTL_MS`.
 * - **Días anteriores**: se guardan `OLD_TTL_MS`. Si al día siguiente se pide
 *   el mismo período, solo se agrega el día que faltaba (`composedRangeFetch`).
 *
 * Verificado con la API: la suma de los días de `consumption-distribution` es
 * igual al rango completo (0.000 % de diferencia), así que unir partes da las
 * mismas cifras que pedir todo junto.
 */

export const RECENT_DAYS = 2
export const RECENT_TTL_MS = 2 * 60 * 60 * 1000
export const OLD_TTL_MS = 7 * 24 * 60 * 60 * 1000

export type RangePartKind = 'old' | 'recent' | 'today'

export interface RangePart {
  kind: RangePartKind
  start: string
  end: string
}

const minKey = (a: string, b: string) => (a < b ? a : b)
const maxKey = (a: string, b: string) => (a > b ? a : b)

function shiftKey(todayKey: string, days: number): string {
  const today = parseDateKey(todayKey)
  if (!today) throw new Error(`Fecha inválida: ${todayKey}`)
  return toDateKey(addDays(today, days))
}

/** Divide [start, end] (YYYY-MM-DD, inclusivo) en días anteriores, recientes y hoy. */
export function splitRange(start: string, end: string, todayKey: string): RangePart[] {
  const oldEnd = shiftKey(todayKey, -(RECENT_DAYS + 1))
  const recentStart = shiftKey(todayKey, -RECENT_DAYS)
  const yesterday = shiftKey(todayKey, -1)
  const parts: RangePart[] = []
  if (start <= oldEnd) parts.push({ kind: 'old', start, end: minKey(end, oldEnd) })
  const rs = maxKey(start, recentStart)
  const re = minKey(end, yesterday)
  if (rs <= re) parts.push({ kind: 'recent', start: rs, end: re })
  if (start <= todayKey && end >= todayKey) parts.push({ kind: 'today', start: todayKey, end: todayKey })
  return parts
}

/** Cuánto se guarda en el navegador un día suelto (null = no se guarda). */
export function dayTtl(day: string, todayKey: string): number | null {
  if (day >= todayKey) return null
  return day >= shiftKey(todayKey, -RECENT_DAYS) ? RECENT_TTL_MS : OLD_TTL_MS
}

/** Cuánto se guarda un rango que no se puede armar por partes (null = no se guarda). */
export function rangeTtl(end: string, todayKey: string): number | null {
  return dayTtl(end, todayKey)
}

// ─── Unir partes ────────────────────────────────────────────────────────────

function rowKey(row: ConsumptionResult): string {
  if (row.measurement_point_id != null) return `mp-${row.measurement_point_id}-${row.is_main ? 'main' : 'point'}`
  return `other-${row.measurement_point_name}`
}

const finite = (value: number | null | undefined) => (typeof value === 'number' && Number.isFinite(value) ? value : 0)

/** Consumo de dos períodos seguidos de un tablero, como si se hubiera pedido el rango completo. */
export function mergeConsumption(
  earlier: ConsumptionDistributionResponse,
  later: ConsumptionDistributionResponse
): ConsumptionDistributionResponse {
  const rows = new Map<string, ConsumptionResult>()
  for (const row of earlier.results ?? []) rows.set(rowKey(row), { ...row })
  for (const row of later.results ?? []) {
    const key = rowKey(row)
    const prev = rows.get(key)
    rows.set(
      key,
      prev
        ? {
            ...row,
            consumption_kwh: finite(prev.consumption_kwh) + finite(row.consumption_kwh),
            first_reading_value: prev.first_reading_value ?? row.first_reading_value,
            first_reading_time: prev.first_reading_time ?? row.first_reading_time,
            last_reading_value: row.last_reading_value ?? prev.last_reading_value,
            last_reading_time: row.last_reading_time ?? prev.last_reading_time,
          }
        : { ...row }
    )
  }
  const main = finite(earlier.main_consumption_kwh) + finite(later.main_consumption_kwh)
  return {
    ...later,
    main_consumption_kwh: main,
    total_measurement_points: Math.max(earlier.total_measurement_points ?? 0, later.total_measurement_points ?? 0),
    date_range: {
      type: 'custom',
      start_date: earlier.date_range?.start_date ?? later.date_range?.start_date,
      end_date: later.date_range?.end_date ?? earlier.date_range?.end_date,
    },
    // Mismo cálculo que el backend: % respecto al medidor general del tablero.
    results: [...rows.values()].map((row) => ({
      ...row,
      consumption_percentage: main > 0 ? (finite(row.consumption_kwh) / main) * 100 : 0,
    })),
  }
}

/** Curva de potencia de dos períodos seguidos (mismas unidades y agrupación). */
export function mergePowerGraph(earlier: PowerGraphResponse, later: PowerGraphResponse): PowerGraphResponse {
  return {
    power_thresholds: later.power_thresholds ?? earlier.power_thresholds,
    results: [...(earlier.results ?? []), ...(later.results ?? [])],
  }
}

// ─── Carga ──────────────────────────────────────────────────────────────────

export interface MapFetchContext {
  todayKey: string
  priority: RequestPriority
  signal?: AbortSignal
}

interface PartLoader<T> {
  namespace: string
  fetchRange: (start: string, end: string) => Promise<T>
  merge: (earlier: T, later: T) => T
}

async function loadParts<T>(start: string, end: string, ctx: MapFetchContext, loader: PartLoader<T>): Promise<T> {
  const scheduled = (s: string, e: string) => scheduleMapRequest(ctx.priority, () => loader.fetchRange(s, e), ctx.signal)
  const parts = splitRange(start, end, ctx.todayKey)
  if (parts.length === 0) return scheduled(start, end)

  const loaded = (await Promise.all(
    parts.map((part): Promise<T> => {
      if (part.kind === 'today') return scheduled(part.start, part.end)
      if (part.kind === 'recent') {
        return cachedFetch(`${loader.namespace}|${part.start}|${part.end}`, RECENT_TTL_MS, () => scheduled(part.start, part.end))
      }
      return composedRangeFetch({
        namespace: loader.namespace,
        start: part.start,
        end: part.end,
        ttlMs: OLD_TTL_MS,
        fetchRange: scheduled,
        merge: loader.merge,
      })
    })
  )) as T[]
  return loaded.reduce((acc, next) => loader.merge(acc, next))
}

/** Consumo de un tablero en el período (por partes, con caché). */
export function loadPanelConsumption(
  sedeId: number,
  panelId: number,
  start: string,
  end: string,
  ctx: MapFetchContext
): Promise<ConsumptionDistributionResponse> {
  return loadParts(start, end, ctx, {
    namespace: `consumption|${sedeId}|${panelId}`,
    fetchRange: (s, e) => fetchConsumptionDistribution(sedeId, panelId, s, e),
    merge: mergeConsumption,
  })
}

/** Curva de potencia de la sede (por partes, con caché). */
export function loadSedePower(
  sedeId: number,
  start: string,
  end: string,
  groupBy: string,
  ctx: MapFetchContext
): Promise<PowerGraphResponse> {
  return loadParts(start, end, ctx, {
    namespace: `power|${sedeId}|${groupBy}`,
    fetchRange: (s, e) => fetchPowerGraph(sedeId, s, e, groupBy),
    merge: mergePowerGraph,
  })
}

/** Cargos de energía de la sede en el período (por partes, con caché). */
export function loadEnergyCharges(sedeId: number, start: string, end: string, ctx: MapFetchContext): Promise<EnergyCharges> {
  return loadParts(start, end, ctx, {
    namespace: `energy-charges|${sedeId}`,
    fetchRange: async (s, e) => extractEnergyCharges(await fetchBillingCalculate(sedeId, s, e)),
    merge: mergeEnergyCharges,
  })
}

/**
 * Cargos de energía de un ciclo de facturación, en un solo pedido con sus fechas
 * exactas. Con esas fechas `billing-calculate` usa la tarifa guardada en el ciclo,
 * la misma con la que el backend calcula los totales de `consumption-yearly`; con
 * cualquier otro rango (como los tramos de `loadEnergyCharges`) usa la tarifa
 * configurada hoy en la sede. Un ciclo en curso se calcula hasta hoy.
 */
export function loadCycleEnergyCharges(
  sedeId: number,
  cycleStart: string,
  cycleEnd: string,
  ctx: Pick<MapFetchContext, 'priority' | 'signal'>
): Promise<EnergyCharges> {
  return scheduleMapRequest(
    ctx.priority,
    async () => extractEnergyCharges(await fetchBillingCalculate(sedeId, cycleStart, cycleEnd)),
    ctx.signal
  )
}

/** Top 3 de desbalance: no se puede armar por partes, se guarda si el período ya pasó. */
export function loadSedeUnbalance(
  sedeId: number,
  start: string,
  end: string,
  ctx: MapFetchContext
): Promise<MostThreeUnbalancedResponse> {
  return cachedFetch(`unbalance|${sedeId}|${start}|${end}`, rangeTtl(end, ctx.todayKey), () =>
    scheduleMapRequest(ctx.priority, () => fetchMostThreeUnbalanced(sedeId, start, end), ctx.signal)
  )
}

/** Consumo por hora de un punto en un día (para comparar días sin pedir semanas enteras). */
export function loadPointDay(
  sedeId: number,
  panelId: number,
  pointId: number,
  day: string,
  ctx: MapFetchContext
): Promise<ReadingsGraphEspecificResponse> {
  return cachedFetch(`point-day|${sedeId}|${panelId}|${pointId}|${day}`, dayTtl(day, ctx.todayKey), () =>
    scheduleMapRequest(ctx.priority, () => fetchReadingsGraphEspecific(sedeId, panelId, pointId, day, day), ctx.signal)
  )
}
