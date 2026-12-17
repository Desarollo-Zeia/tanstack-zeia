import { useCallback, useMemo } from 'react'
import { useQueries, useQuery, type UseQueryResult } from '@tanstack/react-query'
import { fetchHeadquarters } from '../api/headquarters'
import { fetchMeasurementPoints } from '../api/measurement-points'
import type { ConsumptionDistributionResponse, ElectricalPanel } from '../types'
import { scheduleMapRequest } from '../lib/map-request-queue'
import { loadPanelConsumption } from '../lib/network-data'
import { buildNetworkMap, type NetworkPanelInput, type NetworkPeriodRange } from '../lib/network-map'

/**
 * Datos del Mapa de Red de una sede: consumo de cada tablero activo (una
 * consulta por tablero, misma key que "Todos los tableros": el dato es el mismo
 * aunque aquí se arme por partes) + estructura de medidores/puntos para la foto
 * y la fecha de instalación. Es lo primero que se pide: es el diagrama.
 * Sin rango (ciclo sin cargar, fechas sin elegir) no se pide consumo.
 */
export function useNetworkMap(sedeId: number | null, range: NetworkPeriodRange | null, todayKey: string) {
  const { data: headquartersData } = useQuery({
    queryKey: ['headquarters'],
    queryFn: fetchHeadquarters,
  })

  const panels: ElectricalPanel[] = useMemo(() => {
    if (sedeId == null) return []
    const hq = (headquartersData?.results ?? []).find((h) => h.id === sedeId)
    return (hq?.electrical_panels ?? []).filter((p) => p.is_active)
  }, [headquartersData, sedeId])

  const dateAfter = range?.dateAfter ?? ''
  const dateBefore = range?.dateBefore ?? ''

  const combine = useCallback(
    (results: Array<UseQueryResult<ConsumptionDistributionResponse>>): NetworkPanelInput[] =>
      panels.map((panel, index) => ({
        panel,
        data: results[index]?.data,
        isError: results[index]?.isError ?? false,
      })),
    [panels]
  )

  const inputs = useQueries({
    queries: panels.map((panel) => ({
      queryKey: ['consumption-distribution', sedeId, panel.id, dateAfter, dateBefore],
      queryFn: ({ signal }: { signal: AbortSignal }) => {
        if (sedeId == null || !range) throw new Error('Missing parameters')
        return loadPanelConsumption(sedeId, panel.id, range.dateAfter, range.dateBefore, {
          todayKey,
          priority: 'high',
          signal,
        })
      },
      enabled: sedeId != null && range != null,
      staleTime: 5 * 60 * 1000,
    })),
    combine,
  })

  const { data: structure } = useQuery({
    queryKey: ['measurement-points', sedeId],
    queryFn: ({ signal }) => {
      if (sedeId == null) throw new Error('Missing sede')
      return scheduleMapRequest('high', () => fetchMeasurementPoints(sedeId), signal)
    },
    enabled: sedeId != null,
    staleTime: 10 * 60 * 1000,
  })

  const model = useMemo(() => buildNetworkMap(inputs, structure), [inputs, structure])

  return { model }
}
