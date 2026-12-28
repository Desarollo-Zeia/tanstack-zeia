import { useQuery } from '@tanstack/react-query'
import { fetchConsumptionYearly } from '../api/consumption-yearly'
import type { Resource, YearType } from '../types'

interface UseConsumptionYearlyOptions {
  /** Sedes de la consulta, ordenadas por id. */
  sedeIds: number[]
  /**
   * Una sede cualquiera del usuario, la misma aunque cambien los filtros. Sirve para
   * averiguar su empresa: la respuesta de una sede trae `enterprise_id` y con él se
   * piden varias sedes juntas.
   */
  probeSedeId: number | null
  enabled?: boolean
  /** `fiscal` = Año Toronto (nov–oct); sin él, año calendario. */
  yearType?: YearType
}

/** Los totales se recalculan una vez al día (05:30): no hace falta volver a pedirlos seguido. */
const STALE_TIME = 10 * 60 * 1000

/**
 * Histórico anual de una selección de sedes, en un solo pedido con todos los años.
 * - Una sede: `/headquarter/{id}/{recurso}/consumption-yearly/` (trae la tarifa unitaria).
 * - Varias: `/enterprise/{id}/{recurso}/consumption-yearly/?headquarter_ids=…` (trae el detalle por sede).
 */
export function useConsumptionYearly(
  resource: Resource,
  { sedeIds, probeSedeId, enabled = true, yearType = 'calendar' }: UseConsumptionYearlyOptions
) {
  const single = sedeIds.length === 1
  const multi = sedeIds.length > 1
  const fiscal = yearType === 'fiscal'

  const enterprise = useQuery({
    queryKey: ['consumption-yearly', resource, 'enterprise-of', probeSedeId, yearType],
    queryFn: async () => {
      // Pedido chico (un año de una sede): solo interesa el `enterprise_id` del sobre.
      const response = await fetchConsumptionYearly(
        resource,
        { kind: 'headquarter', headquarterId: probeSedeId! },
        fiscal ? { year: new Date().getFullYear(), yearType } : { year: new Date().getFullYear() }
      )
      return response.enterprise_id
    },
    enabled: enabled && multi && probeSedeId != null,
    staleTime: Infinity,
  })
  const enterpriseId = enterprise.data ?? null

  const yearly = useQuery({
    queryKey: single
      ? ['consumption-yearly', resource, 'headquarter', sedeIds[0], yearType]
      : ['consumption-yearly', resource, 'enterprise', enterpriseId, sedeIds.join(','), yearType],
    queryFn: () => {
      if (single) {
        const scope = { kind: 'headquarter' as const, headquarterId: sedeIds[0] }
        return fiscal
          ? fetchConsumptionYearly(resource, scope, { yearType })
          : fetchConsumptionYearly(resource, scope)
      }
      const scope = { kind: 'enterprise' as const, enterpriseId: enterpriseId!, headquarterIds: sedeIds }
      return fiscal
        ? fetchConsumptionYearly(resource, scope, { yearType })
        : fetchConsumptionYearly(resource, scope)
    },
    enabled: enabled && (single || (multi && enterpriseId != null)),
    staleTime: STALE_TIME,
    refetchInterval: STALE_TIME,
  })

  return {
    data: yearly.data,
    isLoading: enterprise.isLoading || yearly.isLoading,
    isError: enterprise.isError || yearly.isError,
    retry: () => {
      if (enterprise.isError) void enterprise.refetch()
      else void yearly.refetch()
    },
  }
}
