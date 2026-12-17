import type { HeadquarterDepartment } from '@/features/dashboard/types'
import type { YearlySede } from '../types'
import { NO_DEPARTMENT, paramToNumber, type GeneralSearch } from './yearly-search'

/** Lo mínimo de `/user/headquarters/` y `/user/water-headquarters/` que usan los filtros. */
interface HeadquarterLike {
  id: number
  name: string
  is_active: boolean
  department?: HeadquarterDepartment | null
}

const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, 'es')

export function toYearlySedes(headquarters: HeadquarterLike[]): YearlySede[] {
  return headquarters.map((hq) => ({
    id: hq.id,
    name: hq.name,
    isActive: hq.is_active,
    department: hq.department ?? null,
  }))
}

/**
 * Sedes de energía y de agua juntas (mismo id = misma sede). Si una lista trae el
 * departamento y la otra no, se queda el que existe.
 */
export function mergeYearlySedes(...lists: YearlySede[][]): YearlySede[] {
  const byId = new Map<number, YearlySede>()
  for (const list of lists) {
    for (const sede of list) {
      const prev = byId.get(sede.id)
      byId.set(
        sede.id,
        prev
          ? { ...prev, isActive: prev.isActive || sede.isActive, department: prev.department ?? sede.department }
          : sede
      )
    }
  }
  return [...byId.values()]
}

export interface LocationOption {
  value: string
  label: string
  count: number
}

/**
 * Departamentos de las sedes (por nombre) y, al final, "Sin ubicación" si alguna no tiene.
 * Si ninguna sede tiene departamento no hay nada que filtrar: lista vacía.
 */
export function getLocationOptions(sedes: YearlySede[]): LocationOption[] {
  const departments = new Map<number, LocationOption>()
  let withoutDepartment = 0
  for (const sede of sedes) {
    if (!sede.department) {
      withoutDepartment++
      continue
    }
    const prev = departments.get(sede.department.id)
    departments.set(sede.department.id, {
      value: String(sede.department.id),
      label: sede.department.name,
      count: (prev?.count ?? 0) + 1,
    })
  }
  if (departments.size === 0) return []
  const options = [...departments.values()].sort((a, b) => a.label.localeCompare(b.label, 'es'))
  if (withoutDepartment > 0) {
    options.push({ value: NO_DEPARTMENT, label: 'Sin ubicación', count: withoutDepartment })
  }
  return options
}

function inLocation(sede: YearlySede, ubicacion: string): boolean {
  if (ubicacion === NO_DEPARTMENT) return sede.department == null
  return sede.department != null && String(sede.department.id) === ubicacion
}

export interface SedeSelection {
  /** Opciones del filtro de ubicación (vacío si ninguna sede tiene departamento). */
  locations: LocationOption[]
  /** Ubicación vigente; undefined si la de la URL no existe. */
  ubicacion: string | undefined
  /** Sedes de la ubicación, por nombre: las opciones del filtro de sede. */
  sedesInLocation: YearlySede[]
  /** Sede elegida; null = todas las de la ubicación. */
  sede: YearlySede | null
  /** Sedes que entran en la consulta, ordenadas por id. */
  ids: number[]
}

/**
 * Qué sedes entran según la URL. Los valores que no corresponden a las sedes del
 * usuario (p. ej. de otra sesión) se ignoran en lugar de mostrar una selección vacía.
 */
export function resolveSedeSelection(sedes: YearlySede[], search: GeneralSearch): SedeSelection {
  const locations = getLocationOptions(sedes)
  const ubicacion = search.ubicacion && locations.some((l) => l.value === search.ubicacion) ? search.ubicacion : undefined
  const sedesInLocation = (ubicacion ? sedes.filter((s) => inLocation(s, ubicacion)) : [...sedes]).sort(byName)
  const sedeId = paramToNumber(search.sede)
  const sede = sedeId != null ? (sedesInLocation.find((s) => s.id === sedeId) ?? null) : null
  const ids = (sede ? [sede.id] : sedesInLocation.map((s) => s.id)).sort((a, b) => a - b)
  return { locations, ubicacion, sedesInLocation, sede, ids }
}
