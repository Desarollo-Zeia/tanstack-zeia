import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { RolePicker } from './role-picker'
import type { User } from '@/features/auth/types'

const { navigate } = vi.hoisted(() => ({ navigate: vi.fn() }))

vi.mock('@tanstack/react-router', () => ({
  useRouter: () => ({ navigate }),
}))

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

function setSession(user: User) {
  localStorage.setItem('zeia-auth', JSON.stringify({ token: 'abc', user }))
}

describe('RolePicker', () => {
  beforeEach(() => {
    localStorage.clear()
    navigate.mockClear()
  })

  it('muestra las dos tarjetas de perfil: gerencia y especialista', () => {
    setSession(mockUser())
    render(<RolePicker />)

    expect(screen.getByRole('button', { name: 'Entrar como Gerencia' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Entrar como Especialista' })).toBeInTheDocument()
  })

  it('al elegir gerencia guarda el perfil y entra al Dashboard General', async () => {
    const user = userEvent.setup()
    setSession(mockUser())
    render(<RolePicker />)

    await user.click(screen.getByRole('button', { name: 'Entrar como Gerencia' }))

    expect(localStorage.getItem('zeia-role')).toBe('gerencia')
    expect(navigate).toHaveBeenCalledWith({ to: '/energia/dashboard/general' })
  })

  it('al elegir especialista guarda el perfil y entra al Mapa de Red', async () => {
    const user = userEvent.setup()
    setSession(mockUser())
    render(<RolePicker />)

    await user.click(screen.getByRole('button', { name: 'Entrar como Especialista' }))

    expect(localStorage.getItem('zeia-role')).toBe('especialista')
    expect(navigate).toHaveBeenCalledWith({ to: '/energia/dashboard/mapa' })
  })

  it('deshabilita el perfil que la cuenta no puede usar', () => {
    setSession(mockUser({ is_user_energy_monitoring: false }))
    render(<RolePicker />)

    expect(screen.getByRole('button', { name: 'Entrar como Gerencia' })).toBeEnabled()
    expect(screen.getByRole('button', { name: 'Especialista no disponible en esta cuenta' })).toBeDisabled()
  })

  it('sin sesión invita a iniciar sesión', () => {
    render(<RolePicker />)

    expect(screen.getByText('Inicia sesión para elegir tu perfil.')).toBeInTheDocument()
  })

  it('va con el encabezado de la plataforma, sin el selector de perfil (el perfil se elige en la página)', () => {
    setSession(mockUser())
    localStorage.setItem('zeia-role', 'gerencia')
    render(<RolePicker />)

    expect(screen.getByRole('button', { name: /cerrar sesión/i })).toBeInTheDocument()
    expect(screen.queryByRole('group', { name: 'Cambiar perfil' })).not.toBeInTheDocument()
  })

  it('marca el perfil con el que se entró la última vez', () => {
    setSession(mockUser())
    localStorage.setItem('zeia-role', 'especialista')
    render(<RolePicker />)

    const especialista = screen.getByRole('button', { name: 'Entrar como Especialista' })
    const gerencia = screen.getByRole('button', { name: 'Entrar como Gerencia' })
    expect(within(especialista).getByText('Perfil actual')).toBeInTheDocument()
    expect(within(gerencia).queryByText('Perfil actual')).not.toBeInTheDocument()
  })
})
