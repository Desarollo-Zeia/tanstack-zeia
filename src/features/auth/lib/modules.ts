import type { User } from '@/features/auth/types'
import { getEnabledResources, type Resource } from '@/features/auth/hooks/use-resource'

/** Inicio de energía: el Mapa de Red es la forma principal de recorrer la app. */
export const ENERGY_HOME_URL = '/energia/dashboard/mapa'

/**
 * Dashboard General (las sedes, luz y agua por año): lo primero que se ve tras el login.
 * No pertenece a un recurso: cambiar de recurso no saca de la página.
 */
export const GENERAL_DASHBOARD_URL = '/energia/dashboard/general'

/** Asistente IA (chat sobre los datos de la empresa). Enlace fijo mientras el backend no envíe el módulo. */
export const ASSISTANT_URL = '/energia/dashboard/asistente'

/**
 * Edificio 3D (piloto): el edificio de las sedes con planos, en 3D. Enlace fijo
 * mientras el backend no envíe el módulo; solo para quien tiene una de esas sedes.
 */
export const BUILDING_3D_URL = '/energia/dashboard/edificio-3d'

/** Consumo Tarifario. El backend lo exige para dar los montos de luz por año (sin él, 403). */
const TARIFARIO_URL = '/energia/dashboard/tarifario'

export function normalizeModuleUrl(url: string | null | undefined): string | null {
  if (!url) return null
  const trimmed = url.trim()
  if (!trimmed) return null
  return trimmed.startsWith('/') ? trimmed : `/${trimmed}`
}

export function getResourceModules(user: User | null, resource: Resource) {
  if (!user) return []
  return resource === 'water' ? (user.water_modules ?? []) : (user.energy_modules ?? [])
}

export function getResourceModuleUrls(user: User | null, resource: Resource): string[] {
  const modules = getResourceModules(user, resource)
  const urls: string[] = []
  for (const module of modules) {
    const moduleUrl = normalizeModuleUrl(module.url)
    if (moduleUrl) urls.push(moduleUrl)
    for (const child of module.children ?? []) {
      const childUrl = normalizeModuleUrl(child.url)
      if (childUrl) urls.push(childUrl)
    }
  }
  return urls
}

export function getFirstResourceModuleUrl(user: User | null, resource: Resource): string | null {
  const modules = getResourceModules(user, resource)
  for (const module of modules) {
    const childUrl = normalizeModuleUrl(module.children?.[0]?.url)
    if (childUrl) return childUrl
    const moduleUrl = normalizeModuleUrl(module.url)
    if (moduleUrl) return moduleUrl
  }
  return null
}

/** Página de inicio de un recurso: en energía el Mapa de Red; en agua, su primer módulo. */
export function getResourceHomeUrl(user: User | null, resource: Resource): string | null {
  if (resource === 'energy') return user ? ENERGY_HOME_URL : null
  return getFirstResourceModuleUrl(user, resource)
}

/**
 * Quién tiene el Dashboard General: quien tiene agua, o luz con el Consumo Tarifario.
 * Con luz sin ese módulo el backend no da los montos y la página quedaría sin datos.
 */
export function hasGeneralDashboard(user: User | null): boolean {
  const resources = getEnabledResources(user)
  if (resources.includes('water')) return true
  return (
    resources.includes('energy') &&
    getResourceModuleUrls(user, 'energy').some((url) => url.replace(/\/+$/, '') === TARIFARIO_URL)
  )
}

/**
 * A dónde va el usuario después del login: primero el resumen de cuánto gasta (Dashboard
 * General); el detalle, en el Mapa de Red y los módulos. Sin el resumen, el Mapa de Red.
 */
export function getDefaultLandingUrl(user: User): string {
  if (hasGeneralDashboard(user)) return GENERAL_DASHBOARD_URL
  if (getEnabledResources(user).includes('energy')) return ENERGY_HOME_URL
  return (
    getFirstResourceModuleUrl(user, 'energy') ??
    getFirstResourceModuleUrl(user, 'water') ??
    '/energia/dashboard/panel'
  )
}
