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

/** El avatar de la tarjeta: el SVG de diseño en línea (decorativo). */
function avatarOf(card: HTMLElement) {
  return card.querySelector('svg[data-avatar]')
}

describe('RolePicker', () => {
  beforeEach(() => {
    localStorage.clear()
    navigate.mockClear()
  })

  it('pregunta si usas Mira o Kai, con el saludo de siempre', () => {
    setSession(mockUser())
    render(<RolePicker />)

    expect(screen.getByText('Perfil de uso')).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1, name: '¿Usas Mira o usas Kai?' })).toBeInTheDocument()
    expect(screen.getByText('Hola, Zeia.')).toBeInTheDocument()
    expect(screen.getByText(/Es la misma cuenta con dos perfiles: elige con cuál entrar/)).toBeInTheDocument()
  })

  it('con los dos perfiles muestra a Mira, para la gerencia, y a Kai, para el especialista técnico', () => {
    setSession(mockUser())
    render(<RolePicker />)

    const mira = screen.getByRole('button', { name: 'Usar Mira' })
    expect(mira).toBeEnabled()
    expect(within(mira).getByText('Para la gerencia')).toBeInTheDocument()
    expect(within(mira).getByText('Mira')).toBeInTheDocument()
    expect(within(mira).getByText('Ve claro.')).toBeInTheDocument()
    expect(
      within(mira).getByText('Lo que gastas y cuánto consume cada inmueble, en luz y agua, sin tecnicismos.')
    ).toBeInTheDocument()
    expect(within(mira).getByText('Abre el Dashboard de gerencia')).toBeInTheDocument()

    const kai = screen.getByRole('button', { name: 'Usar Kai' })
    expect(kai).toBeEnabled()
    expect(within(kai).getByText('Para el especialista técnico')).toBeInTheDocument()
    expect(within(kai).getByText('Kai')).toBeInTheDocument()
    expect(within(kai).getByText('Nunca duerme.')).toBeInTheDocument()
    expect(
      within(kai).getByText('La red de tu operación: tableros, puntos de medición, potencia y alertas.')
    ).toBeInTheDocument()
    expect(within(kai).getByText('Abre el Mapa de Red')).toBeInTheDocument()
  })

  it('cada tarjeta lleva el avatar de diseño de 152 px: Mira en calma y Kai vigilando, que miran al cursor', () => {
    setSession(mockUser())
    render(<RolePicker />)

    const miraAvatar = avatarOf(screen.getByRole('button', { name: 'Usar Mira' }))
    expect(miraAvatar).toHaveAttribute('data-avatar', 'Mira_en_calma')
    expect(miraAvatar).toHaveAttribute('width', '152')
    expect(miraAvatar).toHaveAttribute('height', '152')
    expect(miraAvatar).toHaveAttribute('data-live')

    const kaiAvatar = avatarOf(screen.getByRole('button', { name: 'Usar Kai' }))
    expect(kaiAvatar).toHaveAttribute('data-avatar', 'Kai_vigilando')
    expect(kaiAvatar).toHaveAttribute('width', '152')
    expect(kaiAvatar).toHaveAttribute('height', '152')
    expect(kaiAvatar).toHaveAttribute('data-live')
  })

  it('al usar Mira guarda el perfil y entra al Dashboard de gerencia', async () => {
    const user = userEvent.setup()
    setSession(mockUser())
    render(<RolePicker />)

    await user.click(screen.getByRole('button', { name: 'Usar Mira' }))

    expect(localStorage.getItem('zeia-role')).toBe('gerencia')
    expect(navigate).toHaveBeenCalledWith({ to: '/energia/dashboard/general' })
  })

  it('al usar Kai guarda el perfil y entra al Mapa de Red', async () => {
    const user = userEvent.setup()
    setSession(mockUser())
    render(<RolePicker />)

    await user.click(screen.getByRole('button', { name: 'Usar Kai' }))

    expect(localStorage.getItem('zeia-role')).toBe('especialista')
    expect(navigate).toHaveBeenCalledWith({ to: '/energia/dashboard/mapa' })
  })

  it('sin acceso a Mira: su tarjeta queda bloqueada, con el avatar quieto, en gris al 55 % y candado', async () => {
    const user = userEvent.setup()
    // Solo luz y sin el Consumo Tarifario: la cuenta no tiene el Dashboard de gerencia.
    setSession(mockUser({ is_user_water_monitoring: false }))
    render(<RolePicker />)

    const mira = screen.getByRole('button', { name: 'Mira no disponible en esta cuenta' })
    expect(mira).toBeDisabled()
    expect(within(mira).getByText('No disponible en esta cuenta')).toBeInTheDocument()
    expect(within(mira).queryByText('Usar Mira')).not.toBeInTheDocument()
    expect(within(mira).queryByText('Abre el Dashboard de gerencia')).not.toBeInTheDocument()
    expect(avatarOf(mira)?.parentElement).toHaveClass('grayscale', 'opacity-[0.55]')
    expect(avatarOf(mira)).not.toHaveAttribute('data-live')
    expect(mira.querySelector('.lucide-lock')).toBeInTheDocument()

    await user.click(mira)
    expect(navigate).not.toHaveBeenCalled()
    expect(localStorage.getItem('zeia-role')).toBeNull()

    const kai = screen.getByRole('button', { name: 'Usar Kai' })
    expect(kai).toBeEnabled()
    expect(avatarOf(kai)?.parentElement).not.toHaveClass('grayscale')
    expect(avatarOf(kai)).toHaveAttribute('data-live')
    expect(kai.querySelector('.lucide-lock')).not.toBeInTheDocument()
  })

  it('deshabilita a Kai si la cuenta no tiene energía', () => {
    setSession(mockUser({ is_user_energy_monitoring: false }))
    render(<RolePicker />)

    expect(screen.getByRole('button', { name: 'Usar Mira' })).toBeEnabled()
    expect(screen.getByRole('button', { name: 'Kai no disponible en esta cuenta' })).toBeDisabled()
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

    const kai = screen.getByRole('button', { name: 'Usar Kai' })
    const mira = screen.getByRole('button', { name: 'Usar Mira' })
    expect(within(kai).getByText('Perfil actual')).toBeInTheDocument()
    expect(within(mira).queryByText('Perfil actual')).not.toBeInTheDocument()
  })
})
