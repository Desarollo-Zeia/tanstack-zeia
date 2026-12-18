import { describe, it, expect, vi, beforeEach } from 'vitest'
import type { ReactNode } from 'react'
import { render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { SidebarNav } from './sidebar'
import type { User } from '@/features/auth/types'
import type { Headquarter } from '@/features/dashboard/types'

const { routerState, headquarters } = vi.hoisted(() => ({
  routerState: { location: { pathname: '/energia/dashboard/panel' } },
  headquarters: { results: [] as Headquarter[] },
}))

// Las sedes deciden si va el enlace al Edificio 3D (solo las que tienen su edificio cargado).
vi.mock('@/features/dashboard/api/headquarters', () => ({
  fetchHeadquarters: () => Promise.resolve({ count: headquarters.results.length, results: headquarters.results }),
}))

vi.mock('@tanstack/react-router', () => ({
  Link: ({ to, children }: { to: string; children: ReactNode }) => <a href={to}>{children}</a>,
  useRouterState: (opts?: { select?: (state: typeof routerState) => unknown }) =>
    opts?.select ? opts.select(routerState) : routerState,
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
    energy_modules: [
      {
        name: 'GESTIÓN ENERGÉTICA',
        url: null,
        icon: '',
        is_active: true,
        children: [{ name: 'Panel Dashboard', url: '/energia/dashboard/panel', icon: '' }],
      },
    ],
    water_modules: [
      {
        name: 'Gestión de Agua',
        url: null,
        icon: '',
        monitoring_type: 'water',
        is_active: true,
        children: [{ name: 'Panel Dashboard', url: 'energia/water/dashboard/panel', icon: '' }],
      },
    ],
    is_user_quality_air_auto: false,
    is_user_thermal_comfort: false,
    ...overrides,
  }
}

function setSession(user: User, resource?: 'energy' | 'water') {
  localStorage.setItem('zeia-auth', JSON.stringify({ token: 'abc', user }))
  if (resource) localStorage.setItem('zeia-resource', resource)
}

function renderNav() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <SidebarNav />
    </QueryClientProvider>
  )
}

const sede = (id: number, name: string): Headquarter => ({ id, name, is_active: true, electrical_panels: [] })

describe('SidebarNav — Dashboard general', () => {
  beforeEach(() => {
    localStorage.clear()
    headquarters.results = []
  })

  it('aparece arriba de los módulos de energía cuando el usuario tiene luz y agua', () => {
    setSession(mockUser())
    renderNav()

    const links = screen.getAllByRole('link')
    expect(links[0]).toHaveTextContent('Dashboard general')
    expect(links[0]).toHaveAttribute('href', '/energia/dashboard/general')
    expect(screen.getByRole('link', { name: 'Mapa de Red' })).toBeInTheDocument()
  })

  it('también aparece con el recurso agua activo', () => {
    setSession(mockUser(), 'water')
    renderNav()

    expect(screen.getByRole('link', { name: 'Dashboard general' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Mapa de Red' })).not.toBeInTheDocument()
  })

  it('aparece para quien tiene solo luz con el Consumo Tarifario (los montos de luz salen de ahí)', () => {
    const user = mockUser({ is_user_water_monitoring: false })
    user.energy_modules[0].children.push({ name: 'Consumo Tarifario', url: '/energia/dashboard/tarifario', icon: '' })
    setSession(user)
    renderNav()

    const links = screen.getAllByRole('link')
    expect(links[0]).toHaveTextContent('Dashboard general')
    expect(screen.getByRole('link', { name: 'Mapa de Red' })).toBeInTheDocument()
  })

  it('aparece para quien tiene solo agua', () => {
    setSession(mockUser({ is_user_energy_monitoring: false }), 'water')
    renderNav()

    expect(screen.getByRole('link', { name: 'Dashboard general' })).toBeInTheDocument()
  })

  it('no aparece con solo luz y sin el Consumo Tarifario: el backend no daría los montos', () => {
    setSession(mockUser({ is_user_water_monitoring: false }))
    renderNav()

    expect(screen.queryByRole('link', { name: 'Dashboard general' })).not.toBeInTheDocument()
  })

  it('no se duplica si el backend ya lo manda en los módulos', () => {
    const user = mockUser()
    user.energy_modules[0].children.push({ name: 'Dashboard general', url: 'energia/dashboard/general', icon: '' })
    setSession(user)
    renderNav()

    expect(screen.getAllByRole('link', { name: 'Dashboard general' })).toHaveLength(1)
  })

  it('con perfil especialista, el Mapa de Red va primero', () => {
    setSession(mockUser())
    localStorage.setItem('zeia-role', 'especialista')
    renderNav()

    const links = screen.getAllByRole('link')
    expect(links[0]).toHaveTextContent('Mapa de Red')
    expect(links[1]).toHaveTextContent('Dashboard general')
  })
})

describe('SidebarNav — Edificio 3D', () => {
  beforeEach(() => {
    localStorage.clear()
    headquarters.results = []
  })

  it('aparece junto a los enlaces fijos si alguna sede tiene su edificio cargado', async () => {
    headquarters.results = [sede(1, 'Sede Lima'), sede(2, 'Clínica Sanna San Borja')]
    setSession(mockUser())
    renderNav()

    const link = await screen.findByRole('link', { name: 'Edificio 3D' })
    expect(link).toHaveAttribute('href', '/energia/dashboard/edificio-3d')
    const names = screen.getAllByRole('link').map((item) => item.textContent)
    expect(names.slice(0, 4)).toEqual(['Dashboard general', 'Mapa de Red', 'Edificio 3D', 'Asistente IA'])
  })

  it('no aparece si ninguna sede tiene edificio, ni con el recurso agua', async () => {
    headquarters.results = [sede(1, 'Sede Lima')]
    setSession(mockUser())
    const { unmount } = renderNav()
    await screen.findByRole('link', { name: 'Mapa de Red' })
    expect(screen.queryByRole('link', { name: 'Edificio 3D' })).not.toBeInTheDocument()
    unmount()

    headquarters.results = [sede(2, 'Clínica Sanna San Borja')]
    setSession(mockUser(), 'water')
    renderNav()
    await screen.findByRole('link', { name: 'Dashboard general' })
    expect(screen.queryByRole('link', { name: 'Edificio 3D' })).not.toBeInTheDocument()
  })
})
