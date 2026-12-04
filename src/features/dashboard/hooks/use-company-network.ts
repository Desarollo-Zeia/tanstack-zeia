import { useCallback, useMemo } from 'react'
import { useQueries, type UseQueryResult } from '@tanstack/react-query'
import type { ConsumptionDistributionResponse, Headquarter } from '../types'
import type { RequestPriority } from '../lib/map-request-queue'
import { loadEnergyCharges, loadPanelConsumption } from '../lib/network-data'
import { summarizeEnergyCost, type CurrencyCost, type EnergyCharges } from '../lib/network-cost'
import { buildCompanyNetwork, type CompanyCostState, type CompanyNetwork } from '../lib/network-company'
import type { NetworkPeriodRange } from '../lib/network-map'

const STALE_TIME = 5 * 60 * 1000

/**
 * Consumo de todas las sedes: una consulta por tablero activo de cada sede, con
 * las mismas keys que el mapa de una sede (`useNetworkMap`). Al entrar a una sede
 * su red ya está cargada, y al volver a todas no se pide de nuevo.
 */
export function useCompanyNetwork(
  sedes: Headquarter[],
  range: NetworkPeriodRange | null,
  todayKey: string,
  enabled: boolean
): CompanyNetwork {
  const shown = useMemo(() => (enabled ? sedes : []), [sedes, enabled])
  const pairs = useMemo(
    () => shown.flatMap((hq) => (hq.electrical_panels ?? []).filter((p) => p.is_active).map((panel) => ({ hq, panel }))),
    [shown]
  )
  const dateAfter = range?.dateAfter ?? ''
  const dateBefore = range?.dateBefore ?? ''

  const combine = useCallback(
    (results: Array<UseQueryResult<ConsumptionDistributionResponse>>) =>
      buildCompanyNetwork(
        shown.map((hq) => ({
          id: hq.id,
          name: hq.name,
          panels: pairs.flatMap((pair, index) =>
            pair.hq.id === hq.id ? [{ panel: pair.panel, data: results[index]?.data, isError: results[index]?.isError ?? false }] : []
          ),
        }))
      ),
    [shown, pairs]
  )

  return useQueries({
    queries: pairs.map(({ hq, panel }) => ({
      queryKey: ['consumption-distribution', hq.id, panel.id, dateAfter, dateBefore],
      queryFn: ({ signal }: { signal: AbortSignal }) => {
        if (!range) throw new Error('Missing range')
        return loadPanelConsumption(hq.id, panel.id, range.dateAfter, range.dateBefore, { todayKey, priority: 'high', signal })
      },
      enabled: range != null,
      staleTime: STALE_TIME,
    })),
    combine,
  })
}

/**
 * Cargos de energía de cada sede en el período (misma key que el costo del mapa
 * de una sede, `useNetworkEnergyCost`).
 */
export function useCompanyEnergyCost(
  sedes: Headquarter[],
  range: NetworkPeriodRange | null,
  todayKey: string,
  priority: RequestPriority,
  enabled: boolean
): CompanyCostState {
  const ids = useMemo(() => (enabled ? sedes.map((s) => s.id) : []), [sedes, enabled])
  const dateAfter = range?.dateAfter ?? ''
  const dateBefore = range?.dateBefore ?? ''

  const combine = useCallback(
    (results: Array<UseQueryResult<EnergyCharges>>): CompanyCostState => {
      const bySede = new Map<number, CurrencyCost[]>()
      const failed = new Set<number>()
      results.forEach((result, index) => {
        if (result.data) bySede.set(ids[index], summarizeEnergyCost(result.data))
        else if (result.isError) failed.add(ids[index])
      })
      return { bySede, failed, isLoading: results.some((r) => r.isLoading) }
    },
    [ids]
  )

  return useQueries({
    queries: ids.map((id) => ({
      queryKey: ['network-energy-charges', id, dateAfter, dateBefore],
      queryFn: ({ signal }: { signal: AbortSignal }) => {
        if (!range) throw new Error('Missing range')
        return loadEnergyCharges(id, range.dateAfter, range.dateBefore, { todayKey, priority, signal })
      },
      enabled: range != null,
      staleTime: STALE_TIME,
    })),
    combine,
  })
}
