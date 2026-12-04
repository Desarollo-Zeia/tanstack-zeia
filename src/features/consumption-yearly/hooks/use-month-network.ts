import { useCallback, useMemo } from 'react'
import { useQueries, type UseQueryResult } from '@tanstack/react-query'
import type { ConsumptionDistributionResponse } from '@/features/dashboard/types'
import { loadCycleEnergyCharges, loadPanelConsumption, mergeConsumption } from '@/features/dashboard/lib/network-data'
import { mergeEnergyCharges, summarizeEnergyCost, type CurrencyCost, type EnergyCharges } from '@/features/dashboard/lib/network-cost'
import { buildCompanyNetwork, type CompanyCostState, type CompanyNetwork } from '@/features/dashboard/lib/network-company'
import type { RequestPriority } from '@/features/dashboard/lib/map-request-queue'
import { ENERGY_NETWORK_TEXT, WATER_NETWORK_TEXT, type NetworkResourceText } from '@/features/dashboard/lib/network-resource-text'
import type { Resource } from '../types'
import type { ConsumptionRange, CycleDates, CycleSede } from '../lib/month-network'
import { loadCycleWaterCharges, loadPipeConsumption, summarizeWaterCost } from '../lib/water-network'

const STALE_TIME = 5 * 60 * 1000
const NO_SEDES: CycleSede[] = []

interface LoadContext {
  todayKey: string
  priority: RequestPriority
  signal: AbortSignal
}

/** Cómo se pide cada red. La de luz comparte keys y caché con el módulo Mapa de Red. */
interface NetworkSource {
  text: NetworkResourceText
  consumptionKey: string
  loadConsumption: (sedeId: number, columnId: number, range: ConsumptionRange, ctx: LoadContext) => Promise<ConsumptionDistributionResponse>
  costKey: string
  loadCost: (sedeId: number, cycle: CycleDates, ctx: LoadContext) => Promise<EnergyCharges>
  summarize: (charges: EnergyCharges) => CurrencyCost[]
}

const SOURCES: Record<Resource, NetworkSource> = {
  energy: {
    text: ENERGY_NETWORK_TEXT,
    consumptionKey: 'consumption-distribution',
    loadConsumption: (sedeId, panelId, range, ctx) => loadPanelConsumption(sedeId, panelId, range.dateAfter, range.dateBefore, ctx),
    costKey: 'cycle-energy-charges',
    loadCost: (sedeId, cycle, ctx) => loadCycleEnergyCharges(sedeId, cycle.start, cycle.end, ctx),
    summarize: summarizeEnergyCost,
  },
  water: {
    text: WATER_NETWORK_TEXT,
    consumptionKey: 'water-network-consumption',
    loadConsumption: (sedeId, pipeId, range, ctx) => loadPipeConsumption(sedeId, pipeId, range.dateAfter, range.dateBefore, ctx),
    costKey: 'cycle-water-charges',
    loadCost: (sedeId, cycle, ctx) => loadCycleWaterCharges(sedeId, cycle.start, cycle.end, ctx),
    summarize: summarizeWaterCost,
  },
}

export interface MonthNetworkState {
  company: CompanyNetwork
  cost: CompanyCostState
  /** Vuelve a pedir lo que falló. */
  retry: () => void
}

function refetchFailed(results: Array<UseQueryResult<unknown>>) {
  for (const result of results) if (result.isError) void result.refetch()
}

/** Todas las partes cargadas, unidas; si falta alguna, nada. */
function mergeParts<T>(parts: Array<UseQueryResult<T> | undefined>, merge: (a: T, b: T) => T): T | undefined {
  if (parts.length === 0 || !parts.every((p) => p?.data != null)) return undefined
  return parts.map((p) => p!.data as T).reduce(merge)
}

interface ConsumptionPart {
  sedeId: number
  panelId: number
  range: ConsumptionRange
}

interface CostPart {
  sedeId: number
  cycle: CycleDates
}

/**
 * La red del mes elegido o del año, de luz o de agua: el consumo de cada tablero
 * (o tubería) activo y, con `withCost`, los cargos de cada sede, cada sede en sus ciclos.
 *
 * - El consumo va en un pedido por columna y tramo de ciclos seguidos. En luz usa
 *   las mismas keys y la misma carga por partes que el Mapa de Red (`useCompanyNetwork`):
 *   lo que uno ya pidió, el otro lo tiene.
 * - Los cargos van en un pedido por sede y ciclo, con las fechas exactas del ciclo
 *   (`loadCycleEnergyCharges`, `loadCycleWaterCharges`): así salen con la tarifa
 *   guardada en cada ciclo, la misma del gráfico. En el año se suman ciclo por ciclo.
 *
 * Sin `enabled` no pide nada.
 */
export function useMonthNetwork(
  sedes: CycleSede[],
  withCost: boolean,
  todayKey: string,
  enabled: boolean,
  resource: Resource = 'energy'
): MonthNetworkState {
  const shown = enabled ? sedes : NO_SEDES
  const source = SOURCES[resource]

  // Qué se pide y a qué tablero va cada respuesta.
  const network = useMemo(() => {
    const parts: ConsumptionPart[] = []
    const plan = shown.map((sede) => ({
      id: sede.id,
      name: sede.name,
      panels: sede.panels.map((panel) => ({
        panel,
        indices: sede.ranges.map((range) => {
          parts.push({ sedeId: sede.id, panelId: panel.id, range })
          return parts.length - 1
        }),
      })),
    }))
    return { parts, plan }
  }, [shown])

  const combineNetwork = useCallback(
    (results: Array<UseQueryResult<ConsumptionDistributionResponse>>) => ({
      company: buildCompanyNetwork(
        network.plan.map((sede) => ({
          id: sede.id,
          name: sede.name,
          panels: sede.panels.map(({ panel, indices }) => {
            const own = indices.map((i) => results[i])
            return { panel, data: mergeParts(own, mergeConsumption), isError: own.some((r) => r?.isError ?? false) }
          }),
        })),
        source.text
      ),
      retry: () => refetchFailed(results),
    }),
    [network, source]
  )

  const consumption = useQueries({
    queries: network.parts.map(({ sedeId, panelId, range }) => ({
      queryKey: [source.consumptionKey, sedeId, panelId, range.dateAfter, range.dateBefore],
      queryFn: ({ signal }: { signal: AbortSignal }) =>
        source.loadConsumption(sedeId, panelId, range, { todayKey, priority: 'high', signal }),
      staleTime: STALE_TIME,
    })),
    combine: combineNetwork,
  })

  const charges = useMemo(() => {
    const parts: CostPart[] = []
    const plan = (withCost ? shown : NO_SEDES).map((sede) => ({
      id: sede.id,
      indices: sede.cycles.map((cycle) => {
        parts.push({ sedeId: sede.id, cycle })
        return parts.length - 1
      }),
    }))
    return { parts, plan }
  }, [shown, withCost])

  const combineCost = useCallback(
    (results: Array<UseQueryResult<EnergyCharges>>) => {
      const bySede = new Map<number, CurrencyCost[]>()
      const failed = new Set<number>()
      for (const sede of charges.plan) {
        const own = sede.indices.map((i) => results[i])
        const merged = mergeParts(own, mergeEnergyCharges)
        if (merged) bySede.set(sede.id, source.summarize(merged))
        else if (own.some((r) => r?.isError)) failed.add(sede.id)
      }
      const state: CompanyCostState = { bySede, failed, isLoading: results.some((r) => r.isLoading) }
      return { state, retry: () => refetchFailed(results) }
    },
    [charges, source]
  )

  const cost = useQueries({
    queries: charges.parts.map(({ sedeId, cycle }) => ({
      queryKey: [source.costKey, sedeId, cycle.start, cycle.end],
      queryFn: ({ signal }: { signal: AbortSignal }) => source.loadCost(sedeId, cycle, { todayKey, priority: 'high', signal }),
      staleTime: STALE_TIME,
    })),
    combine: combineCost,
  })

  const retryNetwork = consumption.retry
  const retryCost = cost.retry
  const retry = useCallback(() => {
    retryNetwork()
    retryCost()
  }, [retryNetwork, retryCost])

  return { company: consumption.company, cost: cost.state, retry }
}
