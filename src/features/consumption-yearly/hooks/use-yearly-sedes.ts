import { useQuery } from '@tanstack/react-query'
import { fetchHeadquarters } from '@/features/dashboard/api/headquarters'
import { fetchWaterHeadquarters } from '@/features/water/api/water-headquarters'
import type { Resource, YearlySede } from '../types'
import { toYearlySedes } from '../lib/yearly-sedes'

const selectSedes = (data: { results: Parameters<typeof toYearlySedes>[0] }): YearlySede[] => toYearlySedes(data.results)

/**
 * Sedes del usuario para un recurso. Usa las mismas claves de caché que los demás
 * módulos (`headquarters` / `water-headquarters`), así no se vuelven a pedir.
 */
export function useYearlySedes(resource: Resource, enabled = true) {
  return useQuery({
    queryKey: resource === 'water' ? ['water-headquarters'] : ['headquarters'],
    queryFn: () => (resource === 'water' ? fetchWaterHeadquarters() : fetchHeadquarters()),
    select: selectSedes,
    enabled,
  })
}
