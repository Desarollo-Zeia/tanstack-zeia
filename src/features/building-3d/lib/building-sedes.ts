import { findBuildingId } from '@/features/dashboard/lib/building-layout'
import type { Headquarter } from '@/features/dashboard/types'

export interface BuildingSede {
  headquarter: Headquarter
  /** Carpeta de `data/buildings/` con su edificio. */
  buildingId: string
}

/**
 * Sedes activas del usuario con edificio cargado (piloto: se reconocen por su
 * nombre y el de la empresa, igual que la vista Edificio del Mapa de Red).
 */
export function buildingSedes(headquarters: readonly Headquarter[], companyNames: readonly string[]): BuildingSede[] {
  return headquarters.flatMap((headquarter) => {
    if (!headquarter.is_active) return []
    const buildingId = findBuildingId(headquarter.name, companyNames)
    return buildingId ? [{ headquarter, buildingId }] : []
  })
}
