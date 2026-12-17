import { useCallback } from 'react'
import { useQueries, type UseQueryResult } from '@tanstack/react-query'
import type { ReadingsGraphEspecificResponse } from '../types'
import type { RequestPriority } from '../lib/map-request-queue'
import { loadPointDay } from '../lib/network-data'
import { parseDayProfiles, type DayProfile } from '../lib/network-day-profile'

export interface PointDayProfiles {
  profiles: Map<string, DayProfile>
  /** Días que todavía se están cargando. */
  pending: ReadonlySet<string>
  /** Días que no se pudieron cargar. */
  failed: ReadonlySet<string>
  /** Cuándo llegó el dato de hoy (0 si no se pidió o no llegó). */
  todayUpdatedAt: number
}

/**
 * Consumo por hora de un punto, un pedido por día. Antes se pedían 5 semanas
 * seguidas (46 s medidos con la API real); un día suelto tarda ~1 s y los días
 * pasados quedan guardados en el navegador, así que comparar con las semanas
 * anteriores solo pide lo que falta. Misma key en el detalle del punto y en
 * «Comparar días»: abrir uno después del otro no vuelve a pedir nada.
 */
export function usePointDayProfiles(
  sedeId: number,
  panelId: number,
  pointId: number,
  days: string[],
  todayKey: string,
  priorityOf: (day: string) => RequestPriority
): PointDayProfiles {
  const combine = useCallback(
    (results: Array<UseQueryResult<ReadingsGraphEspecificResponse>>): PointDayProfiles => {
      const profiles = new Map<string, DayProfile>()
      const pending = new Set<string>()
      const failed = new Set<string>()
      let todayUpdatedAt = 0
      results.forEach((result, index) => {
        const day = days[index]
        if (result.isPending) pending.add(day)
        if (result.isError) failed.add(day)
        if (day === todayKey) todayUpdatedAt = result.dataUpdatedAt
        for (const [key, profile] of parseDayProfiles(result.data)) {
          if (key === day) profiles.set(key, profile)
        }
      })
      return { profiles, pending, failed, todayUpdatedAt }
    },
    [days, todayKey]
  )

  return useQueries({
    queries: days.map((day) => ({
      queryKey: ['network-point-day', sedeId, panelId, pointId, day],
      queryFn: ({ signal }: { signal: AbortSignal }) =>
        loadPointDay(sedeId, panelId, pointId, day, { todayKey, priority: priorityOf(day), signal }),
      // Un día pasado ya no cambia (y está guardado); hoy se renueva cada 5 minutos.
      staleTime: day === todayKey ? 5 * 60 * 1000 : Infinity,
    })),
    combine,
  })
}
