import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { RoleSwitcher } from './role-switcher'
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

function setSession(user: User, role: string) {
  localStorage.setItem('zeia-auth', JSON.stringify({ token: 'abc', user }))
  localStorage.setItem('zeia-role', role)
}

/** El avatar mini del botón: el SVG de diseño en línea (decorativo). */
function avatarOf(button: HTMLElement) {
  return button.querySelector('svg[data-avatar]')
}

describe('RoleSwitcher', () => {
  beforeEach(() => {
    localStorage.clear()
    navigate.mockClear()
  })

  it('muestra a Mira y a Kai en el encabezado con su avatar mini de 28 px, que mira al cursor', () => {
    setSession(mockUser(), 'gerencia')
    render(<RoleSwitcher />)

    const group = screen.getByRole('group', { name: 'Cambiar perfil' })
    const mira = within(group).getByRole('button', { name: 'Mira' })
    const kai = within(group).getByRole('button', { name: 'Kai' })
    expect(mira).toHaveAttribute('aria-pressed', 'true')
    expect(kai).toHaveAttribute('aria-pressed', 'false')
    expect(avatarOf(mira)).toHaveAttribute('data-avatar', 'Mira_mini')
    expect(avatarOf(kai)).toHaveAttribute('data-avatar', 'Kai_mini')
    for (const button of [mira, kai]) {
      expect(avatarOf(button)).toHaveAttribute('width', '28')
      expect(avatarOf(button)).toHaveAttribute('height', '28')
      expect(avatarOf(button)).toHaveAttribute('data-live')
    }
  })

  it('al elegir Kai cambia el perfil y lleva al Mapa de Red', async () => {
    const user = userEvent.setup()
    setSession(mockUser(), 'gerencia')
    render(<RoleSwitcher />)

    await user.click(screen.getByRole('button', { name: 'Kai' }))

    expect(localStorage.getItem('zeia-role')).toBe('especialista')
    expect(navigate).toHaveBeenCalledWith({ to: '/energia/dashboard/mapa' })
    expect(screen.getByRole('button', { name: 'Kai' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('sin acceso a Mira: queda bloqueada, con el avatar quieto, en gris al 55 % y candado', () => {
    setSession(mockUser({ is_user_water_monitoring: false }), 'especialista')
    render(<RoleSwitcher />)

    const mira = screen.getByRole('button', { name: 'Mira' })
    expect(mira).toBeDisabled()
    expect(mira).toHaveAttribute('title', 'Mira no disponible en esta cuenta')
    expect(avatarOf(mira)).toHaveClass('grayscale', 'opacity-[0.55]')
    expect(avatarOf(mira)).not.toHaveAttribute('data-live')
    expect(mira.querySelector('.lucide-lock')).toBeInTheDocument()

    const kai = screen.getByRole('button', { name: 'Kai' })
    expect(kai).toBeEnabled()
    expect(avatarOf(kai)).not.toHaveClass('grayscale')
    expect(avatarOf(kai)).toHaveAttribute('data-live')
  })
})
