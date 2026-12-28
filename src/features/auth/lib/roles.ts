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
  /** Nombre del perfil: el de su avatar (Mira, Kai). */
  label: string
  /** La frase del avatar, junto al nombre en la tarjeta. */
  tagline: string
  eyebrow: string
  description: string
  /** Lo que se ve en ese perfil, en pocas palabras (las etiquetas de la tarjeta). */
  highlights: string[]
  destination: string
  /** Avatar de la tarjeta (152 px). SVG tal cual lo entregó diseño: no se cambian colores, forma ni expresión. */
  avatar: string
  /** Avatar mini del encabezado (28 px). */
  miniAvatar: string
  icon: LucideIcon
}

/**
 * Los dos perfiles de una misma cuenta, cada uno con su avatar: Mira, para la
 * gerencia (el gasto y los inmuebles de un vistazo), y Kai, para el especialista
 * técnico (la red, los tableros y los puntos). Los avatares están en
 * `public/images/avatars/`; los demás estados (hablando, avisando, buena noticia)
 * no se usan en la elección de perfil.
 */
export const ROLE_META: Record<Role, RoleMeta> = {
  gerencia: {
    key: 'gerencia',
    label: 'Mira',
    tagline: 'Ve claro.',
    eyebrow: 'Para la gerencia',
    description: 'Lo que gastas y cuánto consume cada inmueble, en luz y agua, sin tecnicismos.',
    highlights: ['Gasto total', 'Inmuebles', 'Hallazgos'],
    destination: 'Abre el Dashboard de gerencia',
    avatar: '/images/avatars/Mira_en_calma.svg',
    miniAvatar: '/images/avatars/Mira_mini.svg',
    icon: LayoutDashboard,
  },
  especialista: {
    key: 'especialista',
    label: 'Kai',
    tagline: 'Nunca duerme.',
    eyebrow: 'Para el especialista técnico',
    description: 'La red de tu operación: tableros, puntos de medición, potencia y alertas.',
    highlights: ['Mapa de Red', 'Potencia', 'Desbalance'],
    destination: 'Abre el Mapa de Red',
    avatar: '/images/avatars/Kai_vigilando.svg',
    miniAvatar: '/images/avatars/Kai_mini.svg',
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
