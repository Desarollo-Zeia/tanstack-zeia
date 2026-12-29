import { describe, it, expect } from 'vitest'
import type { User } from '@/features/auth/types'
import { canUseTorontoCalendar, resolveGeneralCalendar } from './calendar-access'
import { CALENDAR_YEAR } from './year-compare'

function userWithCompanies(names: string[]): User {
  return {
    id: 1,
    email: 'demo@zeia.com.pe',
    first_name: 'Demo',
    last_name: 'Zeia',
    companies: names.map((name, i) => ({ id: i + 1, name, role: 'admin' })),
    is_user_energy_monitoring: true,
    is_user_water_monitoring: false,
    energy_modules: [],
    water_modules: [],
    is_user_quality_air_auto: false,
    is_user_thermal_comfort: false,
  }
}

describe('calendario Año Toronto', () => {
  it('solo está habilitado para la cuenta de Scotiabank', () => {
    expect(canUseTorontoCalendar(userWithCompanies(['Scotiabank']))).toBe(true)
    expect(canUseTorontoCalendar(userWithCompanies(['Banco Scotiabank']))).toBe(true)
    expect(canUseTorontoCalendar(userWithCompanies(['Oechsle']))).toBe(false)
    expect(canUseTorontoCalendar(userWithCompanies(['Tiendas Peruanas']))).toBe(false)
    expect(canUseTorontoCalendar(userWithCompanies(['KFC']))).toBe(false)
    expect(canUseTorontoCalendar(null)).toBe(false)
  })

  it('resuelve Año Toronto solo si está permitido y se pidió en la URL', () => {
    const scotiabank = userWithCompanies(['Scotiabank'])
    expect(resolveGeneralCalendar(scotiabank, 'toronto')).toEqual({ kind: 'fiscal', startMonth: 11 })
    expect(resolveGeneralCalendar(scotiabank, undefined)).toEqual(CALENDAR_YEAR)
    expect(resolveGeneralCalendar(userWithCompanies(['Oechsle']), 'toronto')).toEqual(CALENDAR_YEAR)
    expect(resolveGeneralCalendar(userWithCompanies(['KFC']), 'toronto')).toEqual(CALENDAR_YEAR)
  })
})
