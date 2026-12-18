import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { loadBuildingLayout, loadFloorPlan } from '@/features/dashboard/data/buildings'
import { indexBuilding, type BuildingLayout, type FloorPlan } from '@/features/dashboard/lib/building-layout'
import { activeDistribution, buildingAbsences, floorSummaries } from '@/features/dashboard/lib/building-feeders'
import type { NetworkMapModel } from '@/features/dashboard/lib/network-map'
import { buildScene, buildShell, panelsPerFloor, schematicCount } from '../lib/building-scene'

export interface BuildingData {
  layout: BuildingLayout
  /** Plano de cada piso que lo tiene. */
  plans: ReadonlyMap<string, FloorPlan>
}

/**
 * El edificio de una sede (sus pisos con sus planos) y lo que la plataforma mide
 * en él. Los planos se descargan solo en este módulo, una vez por sesión (son
 * archivos del frontend: no cambian). Mismo `layout` que la vista Edificio.
 */
export function useBuildingModel(buildingId: string | null, model: NetworkMapModel) {
  const { data: layout, isError: layoutError } = useQuery({
    queryKey: ['building-layout', buildingId],
    queryFn: () => {
      if (buildingId == null) throw new Error('Missing building')
      return loadBuildingLayout(buildingId)
    },
    enabled: buildingId != null,
    staleTime: Infinity,
  })
  const current = layout && layout.id === buildingId ? layout : null

  const { data: plans, isError: plansError } = useQuery({
    queryKey: ['building-plans', buildingId],
    queryFn: async (): Promise<ReadonlyMap<string, FloorPlan>> => {
      if (!current) throw new Error('Missing layout')
      const ids = [...new Set(current.levels.map((level) => level.plan))].filter((id) => current.plans[id])
      const loaded = await Promise.all(ids.map((id) => loadFloorPlan(current.id, id).then((plan) => [id, plan] as const)))
      return new Map(loaded)
    },
    enabled: current != null,
    staleTime: Infinity,
  })

  const index = useMemo(() => (current ? indexBuilding(current, model) : null), [current, model])
  const distribution = useMemo(() => (index ? activeDistribution(index, model.panels) : null), [index, model.panels])
  const floors = useMemo(() => (index && distribution ? floorSummaries(index, distribution) : []), [index, distribution])
  const absences = useMemo(() => (index ? buildingAbsences(index, model.panels) : []), [index, model.panels])

  // Losas y muros: dependen solo de los planos (y del tamaño de la grilla en los pisos sin plano).
  const gridCount = current && plans && index && distribution ? schematicCount(current, plans, panelsPerFloor(index, distribution)) : 0
  const shell = useMemo(() => (current && plans ? buildShell(current, plans, gridCount) : null), [current, plans, gridCount])
  const scene = useMemo(
    () => (shell && current && index && distribution ? buildScene(shell, current, index, distribution) : null),
    [shell, current, index, distribution]
  )

  return {
    layout: current,
    index,
    distribution,
    floors,
    absences,
    scene,
    isLoading: buildingId != null && !scene && !layoutError && !plansError,
    isError: layoutError || plansError,
  }
}
