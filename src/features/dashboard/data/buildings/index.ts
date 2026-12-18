import type { BuildingLayout, FloorPlan } from '../../lib/building-layout'

/**
 * Edificios cargados a mano (piloto). Cada carpeta trae `layout.json` (pisos y
 * tableros) y `plans/<plano>.json` (muros simplificados de un piso). Vite arma
 * un archivo aparte por cada uno: `layout.json` se descarga al abrir la vista
 * Edificio o el Edificio 3D; los planos, solo en el Edificio 3D.
 *
 * Ojo: lo que va en el frontend lo puede descargar cualquiera. Para producción
 * estos datos deben venir del backend, detrás del login.
 */
const layouts = import.meta.glob<BuildingLayout>('./*/layout.json', { import: 'default' })
const plans = import.meta.glob<FloorPlan>('./*/plans/*.json', { import: 'default' })

export function loadBuildingLayout(buildingId: string): Promise<BuildingLayout> {
  const load = layouts[`./${buildingId}/layout.json`]
  if (!load) return Promise.reject(new Error(`No hay planos cargados para "${buildingId}"`))
  return load()
}

export function loadFloorPlan(buildingId: string, planId: string): Promise<FloorPlan> {
  const load = plans[`./${buildingId}/plans/${planId}.json`]
  if (!load) return Promise.reject(new Error(`No hay plano "${planId}" para "${buildingId}"`))
  return load()
}
