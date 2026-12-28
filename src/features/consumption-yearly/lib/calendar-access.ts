import type { User } from '@/features/auth/types'
import { resolveCalendar, type CalendarConfig } from './year-compare'

const OECHSLE_ACCOUNT = /oechsle|tiendas\s+peruanas/i

/** El Año Toronto (ciclo fiscal nov–oct) solo está habilitado para la cuenta de Oechsle. */
export function canUseTorontoCalendar(user: User | null): boolean {
  return (user?.companies ?? []).some((company) => OECHSLE_ACCOUNT.test(company.name))
}

export function resolveGeneralCalendar(user: User | null, calendario: 'toronto' | undefined): CalendarConfig {
  const toronto = canUseTorontoCalendar(user) && calendario === 'toronto'
  return resolveCalendar(toronto ? 'fiscal' : undefined, null)
}
