import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useAuth } from '@/features/auth/hooks/use-auth'
import { fetchHeadquarters } from '@/features/dashboard/api/headquarters'
import { buildingSedes } from '../lib/building-sedes'

/**
 * Sedes del usuario que se pueden ver en el Edificio 3D. Misma consulta de sedes
 * que el resto de los módulos (`['headquarters']`): no pide nada nuevo.
 * `enabled: false` (p. ej. con el recurso agua) no consulta.
 */
export function useBuildingSedes(enabled = true) {
  const { user } = useAuth()
  const { data, isLoading } = useQuery({
    queryKey: ['headquarters'],
    queryFn: fetchHeadquarters,
    enabled: enabled && user != null,
    // El sidebar también la usa: no vuelve a pedir las sedes en cada pantalla.
    staleTime: 5 * 60 * 1000,
  })
  const companyNames = useMemo(() => (user?.companies ?? []).map((company) => company.name), [user])
  const headquarters = useMemo(() => data?.results ?? [], [data])
  const sedes = useMemo(() => buildingSedes(headquarters, companyNames), [headquarters, companyNames])
  return { sedes, headquarters, isLoading: enabled && isLoading }
}
