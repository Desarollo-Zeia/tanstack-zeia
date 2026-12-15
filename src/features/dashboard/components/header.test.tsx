import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import { DashboardHeader } from './header'
import type { User } from '@/features/auth/types'

vi.mock('@tanstack/react-router', () => ({
  useRouter: () => ({ navigate: vi.fn() }),
  useRouterState: () => ({ location: { pathname: '/energia/dashboard/panel' } }),
}))

function mockUser(overrides: Partial<User> = {}): User {
  return {
    id: 67,
    email: 'demo@zeia.com.pe',
    first_name: 'Zeia',
    last_name: 'Demo',
    companies: [],
    is_user_energy_monitoring: true,
    is_user_water_monitoring: false,
    energy_modules: [],
    water_modules: [],
    is_user_quality_air_auto: false,
    is_user_thermal_comfort: false,
    ...overrides,
  }
}

function setSession(auth: Record<string, unknown>) {
  localStorage.setItem('zeia-auth', JSON.stringify(auth))
}

describe('DashboardHeader — botón Máxima Demanda Nacional', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.clearAllMocks()
  })

  it('no muestra el botón aunque el usuario tenga maxdemand', () => {
    setSession({ token: 'abc', user: mockUser(), maxdemand: true })

    render(<DashboardHeader />)

    expect(
      screen.queryByRole('button', { name: /máxima demanda nacional/i })
    ).not.toBeInTheDocument()
  })
})
