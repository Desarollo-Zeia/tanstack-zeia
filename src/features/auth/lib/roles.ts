import { LayoutDashboard, Network, type LucideIcon } from 'lucide-react'
import type { User } from '@/features/auth/types'
import type { Role } from '@/features/auth/hooks/use-role'
import { getEnabledResources } from '@/features/auth/hooks/use-resource'
import {
  ENERGY_HOME_URL,
  GENERAL_DASHBOARD_URL,
  getDefaultLandingUrl,
  hasGeneralDashboard,
} from './modules'

export interface RoleMeta {
  key: Role
  label: string
  eyebrow: string
  description: string
  /** Lo que se ve en ese perfil, en pocas palabras (las etiquetas de la tarjeta). */
  highlights: string[]
  destination: string
  icon: LucideIcon
}

/**
 * Los dos perfiles de una misma cuenta: gerencia mira el gasto y los inmuebles
 * de un vistazo; especialista entra a la red, los tableros y los puntos. Los dos
 * usan los colores de la plataforma (no hay un color por perfil).
 */
export const ROLE_META: Record<Role, RoleMeta> = {
  gerencia: {
    key: 'gerencia',
    label: 'Gerencia',
    eyebrow: 'Visión general',
    description: 'Lo que gastas y cuánto consume cada inmueble, en luz y agua, sin tecnicismos.',
    highlights: ['Gasto total', 'Inmuebles', 'Hallazgos'],
    destination: 'Abre el Dashboard general',
    icon: LayoutDashboard,
  },
  especialista: {
    key: 'especialista',
    label: 'Especialista',
    eyebrow: 'Detalle técnico',
    description: 'La red de tu operación: tableros, puntos de medición, potencia y alertas.',
    highlights: ['Mapa de Red', 'Potencia', 'Desbalance'],
    destination: 'Abre el Mapa de Red',
    icon: Network,
  },
}

export const ROLE_ORDER: Role[] = ['gerencia', 'especialista']

/** Si la cuenta tiene los datos que ese perfil usa como inicio. */
export function isRoleAvailable(user: User | null, role: Role): boolean {
  if (!user) return false
  if (role === 'gerencia') return hasGeneralDashboard(user)
  return getEnabledResources(user).includes('energy')
}

/** A dónde entra cada perfil; si su pantalla no está disponible, cae en el inicio de siempre. */
export function getLandingUrlForRole(user: User, role: Role): string {
  if (role === 'gerencia' && hasGeneralDashboard(user)) return GENERAL_DASHBOARD_URL
  if (role === 'especialista' && getEnabledResources(user).includes('energy')) return ENERGY_HOME_URL
  return getDefaultLandingUrl(user)
}
