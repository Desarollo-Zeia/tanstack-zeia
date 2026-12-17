import { describe, it, expect } from 'vitest'
import { getLandingUrlForRole, isRoleAvailable } from './roles'
import type { User } from '@/features/auth/types'

function mockUser(overrides: Partial<User> = {}): User {
  return {
    id: 1,
    email: 'demo@zeia.com.pe',
    first_name: 'Zeia',
    last_name: 'Demo',
    companies: [],
    is_user_energy_monitoring: true,
    is_user_water_monitoring: true,
    energy_modules: [],
    water_modules: [],
    is_user_quality_air_auto: false,
    is_user_thermal_comfort: false,
    ...overrides,
  }
}

const TARIFARIO_MODULE = {
  name: 'Gestión Energética',
  url: null,
  icon: '',
  is_active: true,
  children: [{ name: 'Consumo Tarifario', url: 'energia/dashboard/tarifario', icon: '' }],
}

describe('isRoleAvailable', () => {
  it('gerencia requiere el Dashboard General', () => {
    expect(isRoleAvailable(mockUser(), 'gerencia')).toBe(true)
    expect(isRoleAvailable(mockUser({ is_user_water_monitoring: false }), 'gerencia')).toBe(false)
    expect(
      isRoleAvailable(mockUser({ is_user_water_monitoring: false, energy_modules: [TARIFARIO_MODULE] }), 'gerencia')
    ).toBe(true)
  })

  it('especialista requiere energía (el Mapa de Red)', () => {
    expect(isRoleAvailable(mockUser(), 'especialista')).toBe(true)
    expect(isRoleAvailable(mockUser({ is_user_energy_monitoring: false }), 'especialista')).toBe(false)
  })

  it('sin usuario no hay perfil disponible', () => {
    expect(isRoleAvailable(null, 'gerencia')).toBe(false)
    expect(isRoleAvailable(null, 'especialista')).toBe(false)
  })
})

describe('getLandingUrlForRole', () => {
  it('gerencia entra al Dashboard General', () => {
    expect(getLandingUrlForRole(mockUser(), 'gerencia')).toBe('/energia/dashboard/general')
  })

  it('especialista entra al Mapa de Red', () => {
    expect(getLandingUrlForRole(mockUser(), 'especialista')).toBe('/energia/dashboard/mapa')
  })

  it('si el perfil no tiene su pantalla, cae en el inicio de siempre', () => {
    expect(getLandingUrlForRole(mockUser({ is_user_water_monitoring: false }), 'gerencia')).toBe(
      '/energia/dashboard/mapa'
    )
    expect(getLandingUrlForRole(mockUser({ is_user_energy_monitoring: false }), 'especialista')).toBe(
      '/energia/dashboard/general'
    )
  })
})
