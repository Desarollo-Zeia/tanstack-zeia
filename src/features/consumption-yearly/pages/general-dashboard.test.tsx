import { describe, it, expect, vi, beforeEach } from 'vitest'
import type { ReactNode } from 'react'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { GeneralDashboardContent } from './general-dashboard'
import * as yearlyApi from '../api/consumption-yearly'
import * as headquartersApi from '@/features/dashboard/api/headquarters'
import * as consumptionApi from '@/features/dashboard/api/consumption'
import * as billingCalculateApi from '@/features/dashboard/api/billing-calculate'
import * as waterHeadquartersApi from '@/features/water/api/water-headquarters'
import type { WaterHeadquartersResponse } from '@/features/water/types'
import { buildResponse, type MonthInput, type PeriodInput } from '../fixtures'
import type { ConsumptionYearlyResponse } from '../types'
import type { User } from '@/features/auth/types'
import type { HeadquartersResponse } from '@/features/dashboard/types'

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
const energyHeadquarters: HeadquartersResponse = {
  count: 2,
  results: [
    { id: 199, name: 'Sede Central', is_active: true, department: { id: 15, name: 'Lima' }, electrical_panels: [] },
    { id: 200, name: 'Sede Arequipa', is_active: true, department: { id: 4, name: 'Arequipa' }, electrical_panels: [] },
  ],
}
const waterHeadquarters: WaterHeadquartersResponse = {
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

function mockApi({
  energy = energyYearly,
  headquarters = energyHeadquarters,
  water = waterHeadquarters,
}: { energy?: ConsumptionYearlyResponse; headquarters?: HeadquartersResponse; water?: WaterHeadquartersResponse } = {}) {
  vi.spyOn(headquartersApi, 'fetchHeadquarters').mockResolvedValue(headquarters)
  vi.spyOn(waterHeadquartersApi, 'fetchWaterHeadquarters').mockResolvedValue(water)
  return vi.spyOn(yearlyApi, 'fetchConsumptionYearly').mockImplementation(async (resource, scope, options) => {
    if (scope.kind === 'headquarter') {
      // Con el año filtrado es el pedido que averigua la empresa: solo importa el enterprise_id
      if (options?.year) return buildResponse({ headquarterIds: [scope.headquarterId], years: [], resource })
      return resource === 'water' ? arequipaWater : arequipaEnergy
    }
    return resource === 'water' ? waterYearly : energy
  })
}

describe('GeneralDashboardContent', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    localStorage.clear()
    setSession()
  })

  it('suma el gasto de luz y agua y en S/ los pone en la misma barra de cada mes', async () => {
    mockApi()
    renderPage(<GeneralDashboardContent search={{}} onSearchChange={vi.fn()} />)

    // Luz S/1,750 + agua S/2,080
    expect(await screen.findByRole('group', { name: 'Gasto total' })).toHaveTextContent('S/3,830')
    expect(screen.getByRole('heading', { level: 1, name: 'Dashboard General' })).toBeInTheDocument()
    // Sin subtítulo bajo el título: el espacio queda para la gráfica y las sedes
    expect(screen.queryByText(/mes a mes/)).not.toBeInTheDocument()

    // Una sola fila de barras: la luz y el agua de cada mes en la misma moneda y escala
    const months = screen.getAllByRole('group', { name: 'Meses de 2026' })
    expect(months).toHaveLength(1)
    expect(within(months[0]).getByRole('button', { name: /^Febrero 2026/ })).toHaveAccessibleName(
      'Febrero 2026: S/2,090 (Luz S/1,050 + Agua S/1,040)'
    )
  })

  it('en consumo, cada servicio va en su fila y en su unidad', async () => {
    mockApi()
    renderPage(<GeneralDashboardContent search={{ ver: 'consumo' }} onSearchChange={vi.fn()} />)

    const months = await screen.findAllByRole('group', { name: 'Meses de 2026' })
    expect(months).toHaveLength(2)
    expect(within(months[0]).getByRole('button', { name: /^Febrero 2026/ })).toHaveAccessibleName('Febrero 2026: Luz: 1,400 kWh')
    expect(within(months[1]).getByRole('button', { name: /^Febrero 2026/ })).toHaveAccessibleName('Febrero 2026: Agua: 130 m³')
  })

  it('al lado de la gráfica, los meses que más gastaron; un clic elige el mes', async () => {
    const user = userEvent.setup()
    const onSearchChange = vi.fn()
    mockApi()
    renderPage(<GeneralDashboardContent search={{}} onSearchChange={onSearchChange} />)

    // Febrero S/2,090 de S/3,830
    const focus = await screen.findByRole('complementary', { name: 'Dónde se concentra el gasto' })
    expect(focus).toHaveTextContent('Febrero es el 55% del año')
    const [first, second] = within(focus).getAllByRole('button')
    expect(first).toHaveTextContent('Febrero')
    expect(first).toHaveTextContent('S/2,090')
    expect(second).toHaveTextContent('Enero')
    await user.click(first)
    expect(onSearchChange).toHaveBeenLastCalledWith({ mes: '2' })
  })

  it('con 3 meses cerrados o más marca el promedio, y las barras bajo el promedio van más claras', async () => {
    setSession({ is_user_water_monitoring: false })
    const three = buildResponse({
      headquarterIds: [200],
      years: [{ year: 2026, months: { 1: { consumption: 1, amount: 100 }, 2: { consumption: 1, amount: 400 }, 3: { consumption: 1, amount: 100 } } }],
    })
    mockApi()
    vi.spyOn(yearlyApi, 'fetchConsumptionYearly').mockResolvedValue(three)
    renderPage(<GeneralDashboardContent search={{ ubicacion: '4' }} onSearchChange={vi.fn()} />)

    // (100 + 400 + 100) / 3
    expect(await screen.findByText('Promedio S/200 al mes')).toBeInTheDocument()
    expect(screen.getByRole('group', { name: 'Gasto total' })).toHaveTextContent('≈ S/200 al mes')
    expect(screen.getByText('Barras más claras: bajo el promedio')).toBeInTheDocument()
  })

  it('sin mes en la URL no hay mes elegido; un clic elige el mes y otro clic lo suelta', async () => {
    const user = userEvent.setup()
    const onSearchChange = vi.fn()
    mockApi()
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>
    const view = render(<GeneralDashboardContent search={{}} onSearchChange={onSearchChange} />, { wrapper })

    const [luzMonths] = await screen.findAllByRole('group', { name: 'Meses de 2026' })
    const february = within(luzMonths).getByRole('button', { name: /^Febrero 2026/ })
    expect(february).toHaveAttribute('aria-pressed', 'false')

    await user.click(february)
    expect(onSearchChange).toHaveBeenLastCalledWith({ mes: '2' })

    view.rerender(<GeneralDashboardContent search={{ mes: '2' }} onSearchChange={onSearchChange} />)
    const [luzAgain] = screen.getAllByRole('group', { name: 'Meses de 2026' })
    const selected = within(luzAgain).getByRole('button', { name: /^Febrero 2026/ })
    expect(selected).toHaveAttribute('aria-pressed', 'true')
    await user.click(selected)
    expect(onSearchChange).toHaveBeenLastCalledWith({ mes: undefined })
  })

  it('la cabecera dice cuánto pesa cada servicio en el gasto', async () => {
    mockApi()
    renderPage(<GeneralDashboardContent search={{}} onSearchChange={vi.fn()} />)

    // Luz S/1,750 y agua S/2,080 de S/3,830
    const luz = await screen.findByRole('group', { name: 'Luz' })
    expect(luz).toHaveTextContent('2,800 kWh')
    expect(luz).toHaveTextContent('S/1,750 · 46% del gasto')
    expect(screen.getByRole('group', { name: 'Agua' })).toHaveTextContent('S/2,080 · 54% del gasto')
    // Con 2 meses no hay promedio por mes: sería casi el mismo mes
    expect(screen.getByRole('group', { name: 'Gasto total' })).not.toHaveTextContent('al mes')
  })

  it('en consumo muestra cada servicio en su unidad', async () => {
    const user = userEvent.setup()
    const onSearchChange = vi.fn()
    mockApi()
    const view = renderPage(<GeneralDashboardContent search={{}} onSearchChange={onSearchChange} />)

    await screen.findByRole('group', { name: 'Gasto total' })
    await user.click(screen.getByRole('button', { name: 'Consumo' }))
    expect(onSearchChange).toHaveBeenLastCalledWith({ ver: 'consumo' })

    view.unmount()
    renderPage(<GeneralDashboardContent search={{ ver: 'consumo' }} onSearchChange={onSearchChange} />)
    expect(await screen.findByRole('group', { name: 'Luz' })).toHaveTextContent('2,800 kWh')
    expect(screen.getByRole('group', { name: 'Agua' })).toHaveTextContent('260 m³')
  })

  it('la ubicación filtra las sedes de los dos servicios', async () => {
    const spy = mockApi()
    renderPage(<GeneralDashboardContent search={{ ubicacion: '4' }} onSearchChange={vi.fn()} />)

    // Arequipa (id 200) es la única sede del departamento 4 → pedido de una sede en cada servicio
    expect(await screen.findByRole('group', { name: 'Gasto total' })).toHaveTextContent('S/1,710')
    expect(spy).toHaveBeenCalledWith('energy', { kind: 'headquarter', headquarterId: 200 })
    expect(spy).toHaveBeenCalledWith('water', { kind: 'headquarter', headquarterId: 200 })
    expect(spy).not.toHaveBeenCalledWith('energy', expect.objectContaining({ kind: 'enterprise' }))
  })

  it('con un solo servicio muestra solo ese', async () => {
    setSession({ is_user_water_monitoring: false })
    mockApi()
    renderPage(<GeneralDashboardContent search={{}} onSearchChange={vi.fn()} />)

    expect(await screen.findByRole('group', { name: 'Luz' })).toHaveTextContent('S/1,750')
    expect(screen.getAllByRole('group', { name: 'Meses de 2026' })).toHaveLength(1)
    expect(waterHeadquartersApi.fetchWaterHeadquarters).not.toHaveBeenCalled()
    // Las tarjetas no hablan del agua
    expect(screen.queryByRole('group', { name: 'Agua' })).not.toBeInTheDocument()
  })

  it('sin sidebar, los módulos están en el menú «Módulos» de la barra, como en el Mapa de Red', async () => {
    const user = userEvent.setup()
    mockApi()
    renderPage(<GeneralDashboardContent search={{}} onSearchChange={vi.fn()} />)

    await screen.findByRole('group', { name: 'Gasto total' })
    await user.click(screen.getByRole('button', { name: /Módulos/ }))
    expect(within(screen.getByRole('navigation')).getByRole('link', { name: /Mapa de Red/ })).toBeInTheDocument()
  })

  it('la luz lleva al Mapa de Red con las mismas sedes que se ven aquí', async () => {
    mockApi()
    const view = renderPage(<GeneralDashboardContent search={{}} onSearchChange={vi.fn()} />)

    // Todas las sedes aquí → todas las sedes en el mapa
    const luz = await screen.findByRole('group', { name: 'Luz' })
    expect(within(luz).getByRole('link', { name: /Ver dónde se consume/ })).toHaveAttribute(
      'href',
      '/energia/dashboard/mapa?sede=todas&periodo=mes'
    )
    // El agua no tiene mapa
    expect(within(screen.getByRole('group', { name: 'Agua' })).queryByRole('link')).not.toBeInTheDocument()

    // Una sola sede a la vista (Arequipa es la única de su departamento): el mapa abre esa
    view.unmount()
    renderPage(<GeneralDashboardContent search={{ ubicacion: '4' }} onSearchChange={vi.fn()} />)
    const luzArequipa = await screen.findByRole('group', { name: 'Luz' })
    expect(within(luzArequipa).getByRole('link', { name: /Ver dónde se consume/ })).toHaveAttribute(
      'href',
      '/energia/dashboard/mapa?sede=200&periodo=mes'
    )
  })

  it('con un mes elegido no hay enlace al Mapa de Red de ese mes', async () => {
    mockApi()
    renderPage(<GeneralDashboardContent search={{ mes: '2' }} onSearchChange={vi.fn()} />)

    const luz = await screen.findByRole('group', { name: 'Luz' })
    expect(within(luz).getByRole('link', { name: /Ver dónde se consume/ })).toHaveAttribute(
      'href',
      '/energia/dashboard/mapa?sede=todas&periodo=mes'
    )
    expect(screen.queryByRole('link', { name: /en el Mapa de Red/ })).not.toBeInTheDocument()
  })

  it('el año siempre se ve, con flechas apagadas si no hay otro año', async () => {
    mockApi()
    renderPage(<GeneralDashboardContent search={{}} onSearchChange={vi.fn()} />)

    const yearControl = await screen.findByRole('group', { name: 'Año' })
    expect(yearControl).toHaveTextContent('2026')
    expect(within(yearControl).getByRole('button', { name: 'No hay ciclos antes de 2026' })).toBeDisabled()
    expect(within(yearControl).getByRole('button', { name: 'No hay ciclos después de 2026' })).toBeDisabled()
  })

  it('con varios años, las flechas pasan al año anterior', async () => {
    const user = userEvent.setup()
    const onSearchChange = vi.fn()
    const withPrevious = buildResponse({
      headquarterIds: [199, 200],
      years: [
        { year: 2025, months: { 1: month([{ id: 199, consumption: 800, amount: 400 }]) } },
        ...energyYearly.results.map((r) => ({
          year: r.year,
          months: { 1: month([{ id: 199, consumption: 1000, amount: 500 }]) },
        })),
      ],
    })
    mockApi({ energy: withPrevious })
    renderPage(<GeneralDashboardContent search={{}} onSearchChange={onSearchChange} />)

    const yearControl = await screen.findByRole('group', { name: 'Año' })
    await user.click(within(yearControl).getByRole('button', { name: 'Ver 2025' }))
    expect(onSearchChange).toHaveBeenLastCalledWith({ anio: '2025', mes: undefined })
  })

  it('la cabecera une la sede y el año con el gasto total', async () => {
    mockApi()
    renderPage(<GeneralDashboardContent search={{}} onSearchChange={vi.fn()} />)

    const hero = await screen.findByRole('region', { name: 'Gasto total · Todas las sedes · 2026' })
    expect(hero).toHaveTextContent('Todas las sedes')
    expect(hero).toHaveTextContent('2 sedes: Sede Arequipa y Sede Central')
    expect(hero).toHaveTextContent('2 de 12 meses facturados · 1 ene → 28 feb')
    expect(hero).toHaveTextContent('Lo que gastaron todas las sedes en 2026, luz y agua')
    expect(within(hero).getByRole('group', { name: 'Gasto total' })).toHaveTextContent('S/3,830')
  })

  it('la sede se elige en el título de la cabecera: una sede, una ubicación o todas', async () => {
    const user = userEvent.setup()
    const onSearchChange = vi.fn()
    mockApi()
    renderPage(<GeneralDashboardContent search={{ mes: '2' }} onSearchChange={onSearchChange} />)

    const hero = await screen.findByRole('region', { name: /^Gasto total/ })
    await user.click(within(hero).getByRole('button', { name: /Cambiar sede/ }))
    const menu = screen.getByRole('menu', { name: 'Sedes' })
    expect(within(menu).getByRole('menuitemradio', { name: /Todas las sedes/ })).toHaveAttribute('aria-checked', 'true')

    await user.click(within(menu).getByRole('menuitemradio', { name: 'Sede Arequipa' }))
    expect(onSearchChange).toHaveBeenLastCalledWith({ ubicacion: undefined, sede: '200', mes: undefined })
    expect(screen.queryByRole('menu', { name: 'Sedes' })).not.toBeInTheDocument()

    await user.click(within(hero).getByRole('button', { name: /Cambiar sede/ }))
    await user.click(within(screen.getByRole('menu', { name: 'Sedes' })).getByRole('menuitemradio', { name: /^Lima/ }))
    expect(onSearchChange).toHaveBeenLastCalledWith({ ubicacion: '15', sede: undefined, mes: undefined })
  })

  it('con una sola sede, su nombre es solo texto', async () => {
    const one: HeadquartersResponse = { count: 1, results: [energyHeadquarters.results[1]] }
    setSession({ is_user_water_monitoring: false })
    mockApi({ headquarters: one })
    renderPage(<GeneralDashboardContent search={{}} onSearchChange={vi.fn()} />)

    const hero = await screen.findByRole('region', { name: 'Gasto total · Sede Arequipa · 2026' })
    expect(hero).toHaveTextContent('Lo que gastó Sede Arequipa en 2026')
    expect(within(hero).queryByRole('button', { name: /Cambiar sede/ })).not.toBeInTheDocument()
  })

  it('sin ciclos en la sede elegida, igual se puede cambiar de sede', async () => {
    mockApi()
    vi.spyOn(yearlyApi, 'fetchConsumptionYearly').mockResolvedValue(buildResponse({ headquarterIds: [200], years: [] }))
    renderPage(<GeneralDashboardContent search={{ sede: '200' }} onSearchChange={vi.fn()} />)

    expect(await screen.findByText('Todavía no hay ciclos de facturación para esta selección.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Cambiar sede/ })).toHaveTextContent('Sede Arequipa')
  })

  it('con varias sedes, compara las sedes con lo que trae consumption-yearly, sin pedir tableros ni cargos', async () => {
    const distribution = vi.spyOn(consumptionApi, 'fetchConsumptionDistribution')
    const charges = vi.spyOn(billingCalculateApi, 'fetchBillingCalculate')
    mockApi()
    renderPage(<GeneralDashboardContent search={{}} onSearchChange={vi.fn()} />)

    // Central: luz S/1,400 + agua S/720; Arequipa: luz S/350 + agua S/1,360
    const ranking = await screen.findByRole('heading', { name: 'Gasto por sede · todo el año' })
    const card = ranking.closest('section')!
    expect(card).toHaveTextContent('Sede Central es el 55% del total · gastó 1.2× lo de Sede Arequipa')
    const rows = within(card).getAllByRole('button', { name: /^Ver solo|Sede/ })
    expect(rows[0]).toHaveTextContent('Sede Central')
    expect(rows[0]).toHaveTextContent('S/2,120 · 55%')
    expect(rows[1]).toHaveTextContent('S/1,710 · 45%')
    expect(distribution).not.toHaveBeenCalled()
    expect(charges).not.toHaveBeenCalled()
  })

  it('con un mes elegido, compara las sedes en ese mes y un clic en una sede la elige sin perder el mes', async () => {
    const user = userEvent.setup()
    const onSearchChange = vi.fn()
    mockApi()
    renderPage(<GeneralDashboardContent search={{ mes: '2' }} onSearchChange={onSearchChange} />)

    // Febrero: Central S/900 + S/320; Arequipa S/150 + S/720
    const card = (await screen.findByRole('heading', { name: 'Gasto por sede · Febrero' })).closest('section')!
    expect(card).toHaveTextContent('S/1,220 · 58%')
    expect(card).toHaveTextContent('S/870 · 42%')
    await user.click(within(card).getByRole('button', { name: /Sede Central/ }))
    expect(onSearchChange).toHaveBeenLastCalledWith({ sede: '199', mes: '2' })
  })

  it('en consumo, cada servicio compara las sedes en su unidad', async () => {
    mockApi()
    renderPage(<GeneralDashboardContent search={{ ver: 'consumo' }} onSearchChange={vi.fn()} />)

    const luz = (await screen.findByRole('heading', { name: 'Luz por sede · todo el año' })).closest('section')!
    expect(luz).toHaveTextContent('2,100 kWh · 75%')
    const agua = screen.getByRole('heading', { name: 'Agua por sede · todo el año' }).closest('section')!
    expect(agua).toHaveTextContent('170 m³ · 65%')
  })

  it('con una sede, muestra sus ciclos y cuánto cambió cada uno contra el anterior', async () => {
    const user = userEvent.setup()
    const onSearchChange = vi.fn()
    mockApi()
    renderPage(<GeneralDashboardContent search={{ ubicacion: '4' }} onSearchChange={onSearchChange} />)

    expect(await screen.findByRole('heading', { name: /^Ciclos de facturación/ })).toHaveTextContent('Sede Arequipa')
    const luz = screen.getByRole('table', { name: 'Ciclos de luz 2026' })
    const [, february, january] = within(luz).getAllByRole('row')
    // Febrero S/150 vs enero S/200
    expect(february).toHaveTextContent('Febrero')
    expect(february).toHaveTextContent('300 kWh')
    expect(february).toHaveTextContent('−S/50.00')
    expect(february).toHaveTextContent('−25.0%')
    expect(january).toHaveTextContent('S/200')
    await user.click(within(february).getByRole('button', { name: 'Febrero' }))
    expect(onSearchChange).toHaveBeenLastCalledWith({ mes: '2' })
  })

  it('el ciclo en curso no se compara con el anterior', async () => {
    const open = buildResponse({
      headquarterIds: [200],
      years: [
        {
          year: 2026,
          months: { 1: { consumption: 400, amount: 200 }, 2: { consumption: 100, amount: 50, reasons: ['current_cycle'] } },
        },
      ],
    })
    mockApi()
    vi.spyOn(yearlyApi, 'fetchConsumptionYearly').mockImplementation(async (resource) =>
      resource === 'water' ? arequipaWater : open
    )
    renderPage(<GeneralDashboardContent search={{ ubicacion: '4' }} onSearchChange={vi.fn()} />)

    const luz = await screen.findByRole('table', { name: 'Ciclos de luz 2026' })
    const [, february] = within(luz).getAllByRole('row')
    expect(february).toHaveTextContent('en curso')
    expect(february).not.toHaveTextContent('%')
    expect(screen.getByRole('region', { name: /^Gasto total/ })).toHaveTextContent('Febrero sigue abierto: suma hasta hoy')
  })

  it('un mes con ciclo en otra moneda no se rotula «Sin ciclo de facturación»', async () => {
    setSession({ is_user_water_monitoring: false })
    const mixed = buildResponse({
      headquarterIds: [200],
      years: [
        {
          year: 2026,
          months: {
            1: { consumption: 400, amount: 20, currency: 'PEN' },
            2: { consumption: 400, amount: 20, currency: 'PEN' },
            3: { consumption: 400, amount: 20, currency: 'PEN' },
            4: { consumption: 300, amount: 900, currency: 'USD' },
          },
        },
      ],
    })
    mockApi()
    vi.spyOn(yearlyApi, 'fetchConsumptionYearly').mockResolvedValue(mixed)
    renderPage(<GeneralDashboardContent search={{ ubicacion: '4' }} onSearchChange={vi.fn()} />)

    const [months] = await screen.findAllByRole('group', { name: 'Meses de 2026' })
    expect(within(months).getByRole('button', { name: /^Enero 2026/ })).toHaveAccessibleName('Enero 2026: en S/')
    expect(screen.queryByText(/Sin ciclo de facturación · ene/)).not.toBeInTheDocument()
    expect(screen.getByText('Luz: ene–mar con monto en otra moneda')).toBeInTheDocument()
  })

  it('con montos en dos monedas, el total dice de qué meses es y los demás van aparte con los suyos', async () => {
    setSession({ is_user_water_monitoring: false })
    const mixed = buildResponse({
      headquarterIds: [200],
      years: [
        {
          year: 2026,
          months: {
            3: { consumption: 400, amount: 20, currency: 'PEN' },
            4: { consumption: 400, amount: 20, currency: 'PEN' },
            5: { consumption: 400, amount: 20, currency: 'PEN' },
            11: { consumption: 300, amount: 900, currency: 'USD' },
            12: { consumption: 100, amount: 300, currency: 'USD', reasons: ['current_cycle'] },
          },
        },
      ],
    })
    mockApi()
    vi.spyOn(yearlyApi, 'fetchConsumptionYearly').mockResolvedValue(mixed)
    renderPage(<GeneralDashboardContent search={{ ubicacion: '4' }} onSearchChange={vi.fn()} />)

    const total = await screen.findByRole('group', { name: 'Gasto total' })
    // $1,200 de nov–dic; los S/ de mar–may no se suman
    expect(total).toHaveTextContent('$1,200nov–dic')
    expect(total).toHaveTextContent('+ S/60.00 (mar–may) en otra moneda: no se suma al total')
    // Un solo mes cerrado en $: sin promedio por mes
    expect(total).not.toHaveTextContent('al mes')
    // El año no cuenta como facturados los meses en S/
    const hero = screen.getByRole('region', { name: /^Gasto total/ })
    expect(hero).toHaveTextContent('2 de 12 meses facturados en $ · 1 nov → 31 dic (hasta hoy)')
    expect(screen.getByRole('complementary', { name: 'Dónde se concentra el gasto' })).toHaveTextContent(
      'Noviembre es el 75% del total en $'
    )
    // La luz: el consumo es de los 5 meses con ciclo (mar–may y nov–dic) y el monto en $ solo de nov–dic
    expect(screen.getByRole('group', { name: 'Luz' })).toHaveTextContent('1,600 kWh(5 meses)$1,200 (nov–dic)')
  })
})
