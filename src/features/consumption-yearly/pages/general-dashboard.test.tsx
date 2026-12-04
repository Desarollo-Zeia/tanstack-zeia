import { describe, it, expect, vi, beforeEach } from 'vitest'
import type { ReactNode } from 'react'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { GeneralDashboardContent } from './general-dashboard'
import * as yearlyApi from '../api/consumption-yearly'
import * as headquartersApi from '@/features/dashboard/api/headquarters'
import * as waterHeadquartersApi from '@/features/water/api/water-headquarters'
import { buildResponse, type MonthInput, type PeriodInput } from '../fixtures'
import type { User } from '@/features/auth/types'

vi.mock('@tanstack/react-router', () => ({
  // El href lleva la búsqueda, para ver a qué sede apunta el enlace al mapa.
  Link: ({ to, search, children }: { to: string; search?: Record<string, string | undefined>; children: ReactNode }) => {
    const query = new URLSearchParams(Object.entries(search ?? {}).filter((entry): entry is [string, string] => entry[1] != null)).toString()
    return <a href={query ? `${to}?${query}` : to}>{children}</a>
  },
  useRouterState: (opts?: { select?: (state: unknown) => unknown }) => {
    const state = { location: { pathname: '/energia/dashboard/general' } }
    return opts?.select ? opts.select(state) : state
  },
}))

function renderPage(ui: ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>)
}

function setSession(overrides: Partial<User> = {}) {
  const user: User = {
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
  localStorage.setItem('zeia-auth', JSON.stringify({ token: 'abc', user }))
}

function month(periods: PeriodInput[]): MonthInput {
  return {
    consumption: periods.reduce((sum, p) => sum + (p.consumption ?? 0), 0),
    amount: periods.reduce((sum, p) => sum + (p.amount ?? 0), 0),
    periods,
  }
}

// Mismas sedes en luz y agua (mismo id); Arequipa no tiene departamento en la lista de agua.
const energyHeadquarters = {
  count: 2,
  results: [
    { id: 199, name: 'Sede Central', is_active: true, department: { id: 15, name: 'Lima' }, electrical_panels: [] },
    { id: 200, name: 'Sede Arequipa', is_active: true, department: { id: 4, name: 'Arequipa' }, electrical_panels: [] },
  ],
}
const waterHeadquarters = {
  count: 2,
  results: [
    { id: 199, name: 'Sede Central', is_active: true, department: { id: 15, name: 'Lima' }, water_pipes: [] },
    { id: 200, name: 'Sede Arequipa', is_active: true, department: null, water_pipes: [] },
  ],
}

const energyYearly = buildResponse({
  headquarterIds: [199, 200],
  years: [
    {
      year: 2026,
      months: {
        1: month([
          { id: 199, consumption: 1000, amount: 500 },
          { id: 200, consumption: 400, amount: 200 },
        ]),
        2: month([
          { id: 199, consumption: 1100, amount: 900 },
          { id: 200, consumption: 300, amount: 150 },
        ]),
      },
    },
  ],
})

const waterYearly = buildResponse({
  headquarterIds: [199, 200],
  resource: 'water',
  years: [
    {
      year: 2026,
      months: {
        1: month([
          { id: 199, consumption: 50, amount: 400 },
          { id: 200, consumption: 80, amount: 640 },
        ]),
        2: month([
          { id: 199, consumption: 40, amount: 320 },
          { id: 200, consumption: 90, amount: 720 },
        ]),
      },
    },
  ],
})

// Arequipa sola (pedido de una sede: sin `periods`)
const arequipaEnergy = buildResponse({
  headquarterIds: [200],
  years: [{ year: 2026, months: { 1: { consumption: 400, amount: 200 }, 2: { consumption: 300, amount: 150 } } }],
})
const arequipaWater = buildResponse({
  headquarterIds: [200],
  resource: 'water',
  years: [{ year: 2026, months: { 1: { consumption: 80, amount: 640 }, 2: { consumption: 90, amount: 720 } } }],
})

function mockApi() {
  vi.spyOn(headquartersApi, 'fetchHeadquarters').mockResolvedValue(energyHeadquarters)
  vi.spyOn(waterHeadquartersApi, 'fetchWaterHeadquarters').mockResolvedValue(waterHeadquarters)
  return vi.spyOn(yearlyApi, 'fetchConsumptionYearly').mockImplementation(async (resource, scope, options) => {
    if (scope.kind === 'headquarter') {
      // Con el año filtrado es el pedido que averigua la empresa: solo importa el enterprise_id
      if (options?.year) return buildResponse({ headquarterIds: [scope.headquarterId], years: [], resource })
      return resource === 'water' ? arequipaWater : arequipaEnergy
    }
    return resource === 'water' ? waterYearly : energyYearly
  })
}

describe('GeneralDashboardContent', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    localStorage.clear()
    setSession()
  })

  it('suma el gasto de luz y agua y dibuja una fila por servicio', async () => {
    mockApi()
    renderPage(<GeneralDashboardContent search={{}} onSearchChange={vi.fn()} />)

    // Luz S/1,750 + agua S/2,080
    expect(await screen.findByRole('group', { name: 'Gasto total 2026' })).toHaveTextContent('S/3,830')
    expect(screen.getByRole('heading', { level: 1, name: 'Dashboard General' })).toBeInTheDocument()

    const months = screen.getAllByRole('group', { name: 'Meses de 2026' })
    expect(months).toHaveLength(2)
    expect(within(months[0]).getByRole('button', { name: /^Febrero 2026/ })).toHaveAccessibleName('Febrero 2026: Luz: S/1,050')
    expect(within(months[1]).getByRole('button', { name: /^Febrero 2026/ })).toHaveAccessibleName('Febrero 2026: Agua: S/1,040')
  })

  it('el gasto por sede junta luz y agua de cada sede', async () => {
    mockApi()
    renderPage(<GeneralDashboardContent search={{}} onSearchChange={vi.fn()} />)

    const ranking = (await screen.findByRole('heading', { name: 'Gasto por sede · 2026' })).closest('section') as HTMLElement
    const rows = within(ranking).getAllByRole('listitem')
    // Central: luz 1,400 + agua 720 = 2,120; Arequipa: luz 350 + agua 1,360 = 1,710
    expect(rows[0]).toHaveTextContent('Sede Central')
    expect(rows[0]).toHaveTextContent('S/2,120')
    expect(rows[1]).toHaveTextContent('Sede Arequipa')
    expect(rows[1]).toHaveTextContent('S/1,710')
    expect(within(rows[1]).getByTitle('Agua: S/1,360')).toBeInTheDocument()
  })

  it('el detalle abre en el último mes y muestra el gasto, luz y agua', async () => {
    const user = userEvent.setup()
    const onSearchChange = vi.fn()
    mockApi()
    renderPage(<GeneralDashboardContent search={{}} onSearchChange={onSearchChange} />)

    // Sin `mes` en la URL: febrero, el último con ciclo
    const detail = await screen.findByRole('complementary', { name: 'Detalle de Febrero 2026' })
    // Gasto del mes: luz S/1,050 + agua S/1,040
    expect(within(detail).getByText('S/2,090')).toBeInTheDocument()
    expect(within(detail).getByText('S/1,050')).toBeInTheDocument()
    expect(within(detail).getByText('1,400 kWh')).toBeInTheDocument()
    expect(within(detail).getByText('S/1,040')).toBeInTheDocument()
    expect(within(detail).getByText('130 m³')).toBeInTheDocument()

    await user.click(within(detail).getByRole('button', { name: 'Mes anterior' }))
    expect(onSearchChange).toHaveBeenLastCalledWith({ mes: '1' })
  })

  it('las tarjetas dicen cuánto pesa cada servicio en el gasto', async () => {
    mockApi()
    renderPage(<GeneralDashboardContent search={{}} onSearchChange={vi.fn()} />)

    // Luz S/1,750 y agua S/2,080 de S/3,830
    const luz = await screen.findByRole('group', { name: 'Luz 2026' })
    expect(luz).toHaveTextContent('2,800 kWh')
    expect(luz).toHaveTextContent('S/1,750 · 46% del gasto')
    expect(screen.getByRole('group', { name: 'Agua 2026' })).toHaveTextContent('S/2,080 · 54% del gasto')
    // ≈ (S/1,540 + S/2,290) / 2 meses
    expect(screen.getByRole('group', { name: 'Gasto total 2026' })).toHaveTextContent('≈ S/1,915 al mes')
  })

  it('en consumo muestra cada servicio en su unidad', async () => {
    const user = userEvent.setup()
    const onSearchChange = vi.fn()
    mockApi()
    const view = renderPage(<GeneralDashboardContent search={{}} onSearchChange={onSearchChange} />)

    await screen.findByRole('group', { name: 'Gasto total 2026' })
    await user.click(screen.getByRole('button', { name: 'Consumo' }))
    expect(onSearchChange).toHaveBeenLastCalledWith({ ver: 'consumo' })

    view.unmount()
    renderPage(<GeneralDashboardContent search={{ ver: 'consumo' }} onSearchChange={onSearchChange} />)
    expect(await screen.findByRole('group', { name: 'Luz 2026' })).toHaveTextContent('2,800 kWh')
    expect(screen.getByRole('group', { name: 'Agua 2026' })).toHaveTextContent('260 m³')
  })

  it('la ubicación filtra las sedes de los dos servicios', async () => {
    const spy = mockApi()
    renderPage(<GeneralDashboardContent search={{ ubicacion: '4' }} onSearchChange={vi.fn()} />)

    // Arequipa (id 200) es la única sede del departamento 4 → pedido de una sede en cada servicio
    expect(await screen.findByRole('group', { name: 'Gasto total 2026' })).toHaveTextContent('S/1,710')
    expect(spy).toHaveBeenCalledWith('energy', { kind: 'headquarter', headquarterId: 200 })
    expect(spy).toHaveBeenCalledWith('water', { kind: 'headquarter', headquarterId: 200 })
    expect(spy).not.toHaveBeenCalledWith('energy', expect.objectContaining({ kind: 'enterprise' }))
    // Con una sola sede no hay ranking
    expect(screen.queryByRole('heading', { name: 'Gasto por sede · 2026' })).not.toBeInTheDocument()
  })

  it('con un solo servicio muestra solo ese', async () => {
    setSession({ is_user_water_monitoring: false })
    mockApi()
    renderPage(<GeneralDashboardContent search={{}} onSearchChange={vi.fn()} />)

    expect(await screen.findByRole('group', { name: 'Luz 2026' })).toHaveTextContent('S/1,750')
    expect(screen.getAllByRole('group', { name: 'Meses de 2026' })).toHaveLength(1)
    expect(waterHeadquartersApi.fetchWaterHeadquarters).not.toHaveBeenCalled()
    // Los textos no hablan del agua
    expect(screen.getByText('Luz mes a mes · Todas las sedes')).toBeInTheDocument()
    expect(screen.getByText(/^Luz en S\/ · variación/)).toBeInTheDocument()
  })

  it('la luz lleva al Mapa de Red con las mismas sedes que se ven aquí', async () => {
    mockApi()
    const view = renderPage(<GeneralDashboardContent search={{}} onSearchChange={vi.fn()} />)

    // Todas las sedes aquí → todas las sedes en el mapa
    const luz = await screen.findByRole('group', { name: 'Luz 2026' })
    expect(within(luz).getByRole('link', { name: /Ver dónde se consume/ })).toHaveAttribute(
      'href',
      '/energia/dashboard/mapa?sede=todas&periodo=mes'
    )
    // El agua no tiene mapa
    expect(within(screen.getByRole('group', { name: 'Agua 2026' })).queryByRole('link')).not.toBeInTheDocument()

    // Una sola sede a la vista (Arequipa es la única de su departamento): el mapa abre esa
    view.unmount()
    renderPage(<GeneralDashboardContent search={{ ubicacion: '4' }} onSearchChange={vi.fn()} />)
    const luzArequipa = await screen.findByRole('group', { name: 'Luz 2026' })
    expect(within(luzArequipa).getByRole('link', { name: /Ver dónde se consume/ })).toHaveAttribute(
      'href',
      '/energia/dashboard/mapa?sede=200&periodo=mes'
    )
  })

  it('el detalle del mes abre ese ciclo en el mapa, con el costo de cada tablero', async () => {
    mockApi()
    renderPage(<GeneralDashboardContent search={{}} onSearchChange={vi.fn()} />)

    // Febrero 2026 (el último con ciclo): del 1 al 28, en soles → capa Costo
    const detail = await screen.findByRole('complementary', { name: 'Detalle de Febrero 2026' })
    expect(within(detail).getByRole('link', { name: /Ver en qué tableros se gastó/ })).toHaveAttribute(
      'href',
      '/energia/dashboard/mapa?sede=todas&periodo=custom&desde=2026-02-01&hasta=2026-02-28&capa=costo'
    )
    // Solo la luz tiene tableros en el mapa
    expect(within(detail).getAllByRole('link')).toHaveLength(1)
  })
})
