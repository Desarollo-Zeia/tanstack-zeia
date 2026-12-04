import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import type { ReactNode } from 'react'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { GeneralDashboardContent } from './general-dashboard'
import * as yearlyApi from '../api/consumption-yearly'
import * as headquartersApi from '@/features/dashboard/api/headquarters'
import * as consumptionApi from '@/features/dashboard/api/consumption'
import * as billingCalculateApi from '@/features/dashboard/api/billing-calculate'
import * as waterHeadquartersApi from '@/features/water/api/water-headquarters'
import * as waterDistributionApi from '@/features/water/api/water-consumption-distribution'
import * as waterBillingApi from '@/features/water/api/water-billing-calculate'
import type { WaterBillingCalculateResponse, WaterDistributionResponse, WaterHeadquartersResponse } from '@/features/water/types'
import { createMemoryStore, setPersistentStore } from '@/lib/persistent-cache'
import { buildResponse, type MonthInput, type PeriodInput } from '../fixtures'
import type { ConsumptionYearlyResponse } from '../types'
import type { User } from '@/features/auth/types'
import type {
  BillingCalculateResponse,
  ConsumptionDistributionResponse,
  ConsumptionResult,
  HeadquartersResponse,
} from '@/features/dashboard/types'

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

  it('suma el gasto de luz y agua y dibuja una fila por servicio', async () => {
    mockApi()
    renderPage(<GeneralDashboardContent search={{}} onSearchChange={vi.fn()} />)

    // Luz S/1,750 + agua S/2,080
    expect(await screen.findByRole('group', { name: 'Gasto total 2026' })).toHaveTextContent('S/3,830')
    expect(screen.getByRole('heading', { level: 1, name: 'Dashboard General' })).toBeInTheDocument()
    // Sin subtítulo bajo el título: el espacio queda para la gráfica y el mapa
    expect(screen.queryByText(/mes a mes/)).not.toBeInTheDocument()

    const months = screen.getAllByRole('group', { name: 'Meses de 2026' })
    expect(months).toHaveLength(2)
    expect(within(months[0]).getByRole('button', { name: /^Febrero 2026/ })).toHaveAccessibleName('Febrero 2026: Luz: S/1,050')
    expect(within(months[1]).getByRole('button', { name: /^Febrero 2026/ })).toHaveAccessibleName('Febrero 2026: Agua: S/1,040')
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
    // Ya no hay detalle del mes ni ranking de sedes: el Mapa de Red muestra eso
    expect(screen.queryByRole('complementary', { name: /^Detalle de/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: /^Gasto por sede/ })).not.toBeInTheDocument()

    await user.click(february)
    expect(onSearchChange).toHaveBeenLastCalledWith({ mes: '2' })

    view.rerender(<GeneralDashboardContent search={{ mes: '2' }} onSearchChange={onSearchChange} />)
    const [luzAgain] = screen.getAllByRole('group', { name: 'Meses de 2026' })
    const selected = within(luzAgain).getByRole('button', { name: /^Febrero 2026/ })
    expect(selected).toHaveAttribute('aria-pressed', 'true')
    await user.click(selected)
    expect(onSearchChange).toHaveBeenLastCalledWith({ mes: undefined })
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
  })

  it('con un solo servicio muestra solo ese', async () => {
    setSession({ is_user_water_monitoring: false })
    mockApi()
    renderPage(<GeneralDashboardContent search={{}} onSearchChange={vi.fn()} />)

    expect(await screen.findByRole('group', { name: 'Luz 2026' })).toHaveTextContent('S/1,750')
    expect(screen.getAllByRole('group', { name: 'Meses de 2026' })).toHaveLength(1)
    expect(waterHeadquartersApi.fetchWaterHeadquarters).not.toHaveBeenCalled()
    // Las tarjetas no hablan del agua
    expect(screen.queryByRole('group', { name: 'Agua 2026' })).not.toBeInTheDocument()
  })

  it('sin sidebar, los módulos están en el menú «Módulos» de la barra, como en el Mapa de Red', async () => {
    const user = userEvent.setup()
    mockApi()
    renderPage(<GeneralDashboardContent search={{}} onSearchChange={vi.fn()} />)

    await screen.findByRole('group', { name: 'Gasto total 2026' })
    await user.click(screen.getByRole('button', { name: /Módulos/ }))
    expect(within(screen.getByRole('navigation')).getByRole('link', { name: /Mapa de Red/ })).toBeInTheDocument()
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
})

// ─── El Mapa de Red del mes elegido o del año (sedes → tableros → puntos) ────

const panel = (id: number, name: string) => ({ id, name, is_active: true, type: 'trifasico', threads: 3 })

const headquartersWithPanels: HeadquartersResponse = {
  count: 2,
  results: [
    { ...energyHeadquarters.results[0], electrical_panels: [panel(11, 'TG-Central'), panel(12, 'TD-Cocina')] },
    { ...energyHeadquarters.results[1], electrical_panels: [panel(21, 'TG-Arequipa')] },
  ],
}

// Arequipa factura del 16 al 15: su ciclo de febrero va del 16 de enero al 15 de febrero.
const energyCycles = buildResponse({
  headquarterIds: [199, 200],
  years: [
    {
      year: 2026,
      months: {
        1: month([
          { id: 199, consumption: 1000, amount: 800 },
          { id: 200, consumption: 300, amount: 200, start: '2025-12-16', end: '2026-01-15' },
        ]),
        2: month([
          { id: 199, consumption: 1200, amount: 900 },
          { id: 200, consumption: 400, amount: 300, start: '2026-01-16', end: '2026-02-15' },
        ]),
      },
    },
  ],
})

// Lo que mide cada tablero: el medidor general y sus puntos (sin id: otras cargas).
const MEASURED: Record<number, { main: number; points: Array<[number | null, string, number]> }> = {
  11: { main: 800, points: [[111, 'Clima', 500], [112, 'Iluminación', 200], [null, 'Otras cargas', 100]] },
  12: { main: 400, points: [[121, 'Hornos', 300], [null, 'Otras cargas', 100]] },
  21: { main: 400, points: [[211, 'Bombas', 250], [null, 'Otras cargas', 150]] },
}

function reading(id: number | null, name: string, kwh: number, main: number, isMain = false): ConsumptionResult {
  return {
    measurement_point_id: id,
    measurement_point_name: name,
    device_name: null,
    is_main: isMain,
    is_active: true,
    is_other_loads: id == null,
    consumption_kwh: kwh,
    consumption_percentage: (kwh / main) * 100,
    channel: null,
    type: 'energy',
    capacity: null,
    hardware: null,
    first_reading_value: null,
    last_reading_value: null,
    first_reading_time: null,
    last_reading_time: null,
  }
}

function distribution(sedeId: number, panelId: number, start: string, end: string): ConsumptionDistributionResponse {
  const { main, points } = MEASURED[panelId]
  return {
    headquarter_id: sedeId,
    electrical_panel_id: panelId,
    electrical_panel_name: `Tablero ${panelId}`,
    main_consumption_kwh: main,
    total_measurement_points: points.length + 1,
    date_range: { type: 'custom', start_date: start, end_date: end },
    results: [reading(panelId * 10, 'Medidor general', main, main, true), ...points.map(([id, name, kwh]) => reading(id, name, kwh, main))],
  }
}

// Cargos de energía: Central paga S/0.50 por kWh y Arequipa S/0.60.
const ENERGY_CHARGES: Record<number, { value: number; kwh: number }> = {
  199: { value: 600, kwh: 1200 },
  200: { value: 240, kwh: 400 },
}

function charges(sedeId: number, start: string, end: string): BillingCalculateResponse {
  const { value, kwh } = ENERGY_CHARGES[sedeId]
  return {
    headquarter_id: sedeId,
    start_date: start,
    end_date: end,
    results: [
      { code: 'energia_activa', name: 'Energía activa', value, currency: 'PEN', details: { consumption: kwh, unit: 'kWh', rate: value / kwh, rate_unit: 'PEN/kWh' } },
      // La potencia no se reparte entre los tableros
      { code: 'potencia', name: 'Potencia', value: 500, currency: 'PEN', details: { max_power: 50, max_power_datetime: null, rate: 10, rate_unit: 'PEN/kW' } },
    ],
    total_amount: value + 500,
    currency: 'PEN',
    totals_by_currency: { PEN: value + 500 },
  }
}

function mockNetwork() {
  return {
    consumption: vi
      .spyOn(consumptionApi, 'fetchConsumptionDistribution')
      .mockImplementation(async (sedeId, panelId, start, end) => distribution(sedeId, panelId, start, end)),
    billing: vi
      .spyOn(billingCalculateApi, 'fetchBillingCalculate')
      .mockImplementation(async (sedeId, start, end) => charges(sedeId, start, end)),
  }
}

// ─── La red de agua: cada sede con sus tuberías ─────────────────────────────

const waterHeadquartersWithPipes: WaterHeadquartersResponse = {
  count: 2,
  results: [
    { ...waterHeadquarters.results[0], water_pipes: [{ id: 31, name: 'Ingreso Central', is_active: true, is_main: true }] },
    { ...waterHeadquarters.results[1], water_pipes: [{ id: 41, name: 'Ingreso Arequipa', is_active: true, is_main: true }] },
  ],
}

// Lo que mide cada tubería, en litros: el medidor principal y sus puntos (sin id: otros consumos).
const WATER_MEASURED: Record<number, { main: number; points: Array<[number | null, string, number]> }> = {
  31: { main: 20000, points: [[311, 'Cocina', 15000], [null, 'Otros consumos', 5000]] },
  41: { main: 8000, points: [[411, 'Baños', 8000]] },
}

function waterDistribution(pipeId: number, start: string, end: string): WaterDistributionResponse {
  const { main, points } = WATER_MEASURED[pipeId]
  const row = (id: number | null, name: string, liters: number, isMain = false) => ({
    measurement_point_water_id: id,
    measurement_point_water_name: name,
    dev_eui: null,
    is_main: isMain,
    is_active: true,
    consumption_litros: liters,
    consumption_percentage: (liters / main) * 100,
    first_reading_value: null,
    last_reading_value: null,
    first_reading_time: null,
    last_reading_time: null,
    is_highest: false,
  })
  return {
    water_pipe_id: pipeId,
    water_pipe_name: `Tubería ${pipeId}`,
    main_consumption_litros: main,
    total_measurement_points: points.length + 1,
    date_range: { type: 'custom', start_date: start, end_date: end },
    results: [row(pipeId * 10, 'Medidor principal', main, true), ...points.map(([id, name, liters]) => row(id, name, liters))],
  }
}

// Cargos de agua de cada ciclo: Central S/80 y Arequipa S/32.
const WATER_CHARGES: Record<number, number> = { 199: 80, 200: 32 }

function waterCharges(sedeId: number, start: string, end: string): WaterBillingCalculateResponse {
  const value = WATER_CHARGES[sedeId]
  return {
    headquarter_id: sedeId,
    start_date: start,
    end_date: end,
    results: [{ code: 'agua_potable', name: 'Agua potable', value, currency: 'PEN', details: { consumption: 20, unit: 'm³', rate: value / 20, rate_unit: 'PEN/m³' } }],
    total_amount: value,
    currency: 'PEN',
    totals_by_currency: { PEN: value },
  }
}

function mockWaterNetwork() {
  return {
    distribution: vi
      .spyOn(waterDistributionApi, 'fetchWaterConsumptionDistribution')
      .mockImplementation(async (pipeId, start, end) => waterDistribution(pipeId, start, end)),
    billing: vi
      .spyOn(waterBillingApi, 'fetchWaterBillingCalculate')
      .mockImplementation(async (sedeId, start, end) => waterCharges(sedeId, start, end)),
  }
}

/** La tarjeta del Mapa de Red (del mes elegido o del año), al lado o debajo de la gráfica. */
async function findMap(period: string): Promise<HTMLElement> {
  const heading = await screen.findByRole('heading', { name: `Mapa de Red · ${period}` })
  return heading.closest('section') as HTMLElement
}

describe('GeneralDashboardContent · Mapa de Red', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    localStorage.clear()
    setSession()
    // Febrero ya cerró (cada ciclo se pide completo) y nada queda guardado de un test a otro.
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 2, 10, 12))
    setPersistentStore(createMemoryStore())
  })

  afterEach(() => {
    vi.useRealTimers()
    setPersistentStore(null)
  })

  it('con un mes elegido, el mapa muestra cuánto se gastó en cada sede y tablero en su ciclo', async () => {
    const user = userEvent.setup()
    const onSearchChange = vi.fn()
    mockApi({ energy: energyCycles, headquarters: headquartersWithPanels })
    const { consumption, billing } = mockNetwork()
    renderPage(<GeneralDashboardContent search={{ mes: '2' }} onSearchChange={onSearchChange} />)

    const map = await findMap('Febrero 2026')
    // En S/ (el selector por defecto): los cargos de energía de cada sede y de sus tableros
    const central = await within(map).findByRole('button', { name: /^Sede Sede Central: S\/600 en energía/ })
    expect(within(map).getByRole('button', { name: /^Sede Sede Arequipa: S\/240 en energía/ })).toBeInTheDocument()
    // 800 kWh × S/0.50 de su sede
    expect(within(map).getByRole('button', { name: /^Tablero TG-Central: S\/400 en energía/ })).toBeInTheDocument()

    // Cada sede con su ciclo de febrero
    expect(map).toHaveTextContent('cada sede en su ciclo')
    expect(consumption).toHaveBeenCalledWith(199, 11, '2026-02-01', '2026-02-28')
    expect(consumption).toHaveBeenCalledWith(200, 21, '2026-01-16', '2026-02-15')
    expect(billing).toHaveBeenCalledWith(200, '2026-01-16', '2026-02-15')

    // Clic en una sede: el dashboard pasa a esa sede, en el mismo mes
    await user.click(central)
    expect(onSearchChange).toHaveBeenLastCalledWith({ sede: '199', mes: '2' })
  })

  it('sin mes elegido, el mapa muestra el año: cada sede con todos sus ciclos', async () => {
    const user = userEvent.setup()
    const onSearchChange = vi.fn()
    mockApi({ energy: energyCycles, headquarters: headquartersWithPanels })
    const { consumption, billing } = mockNetwork()
    renderPage(<GeneralDashboardContent search={{}} onSearchChange={onSearchChange} />)

    const map = await findMap('2026')
    // Los cargos de energía de los dos ciclos de cada sede, sumados: 2 × S/600 y 2 × S/240
    const central = await within(map).findByRole('button', { name: /^Sede Sede Central: S\/1,200 en energía/ })
    expect(within(map).getByRole('button', { name: /^Sede Sede Arequipa: S\/480 en energía/ })).toBeInTheDocument()
    expect(map).toHaveTextContent('cada sede en sus ciclos del año')
    // Cada ciclo con sus fechas exactas: la tarifa guardada de cada uno, como el gráfico
    expect(billing).toHaveBeenCalledWith(199, '2026-01-01', '2026-01-31')
    expect(billing).toHaveBeenCalledWith(199, '2026-02-01', '2026-02-28')
    expect(billing).toHaveBeenCalledWith(200, '2025-12-16', '2026-01-15')
    expect(billing).toHaveBeenCalledWith(200, '2026-01-16', '2026-02-15')
    expect(billing).toHaveBeenCalledTimes(4)
    // El consumo de los ciclos seguidos, en un solo tramo por tablero
    expect(consumption).toHaveBeenCalledWith(199, 11, '2026-01-01', '2026-02-28')
    expect(consumption).toHaveBeenCalledWith(200, 21, '2025-12-16', '2026-02-15')

    // Clic en una sede: el dashboard pasa a esa sede y sigue en el año
    await user.click(central)
    expect(onSearchChange).toHaveBeenLastCalledWith({ sede: '199', mes: undefined })
  })

  it('el mapa sigue a la gráfica: otro clic en el mes elegido vuelve al año', async () => {
    const user = userEvent.setup()
    const onSearchChange = vi.fn()
    mockApi({ energy: energyCycles, headquarters: headquartersWithPanels })
    mockNetwork()
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>
    const view = render(<GeneralDashboardContent search={{ mes: '2' }} onSearchChange={onSearchChange} />, { wrapper })

    const february = await findMap('Febrero 2026')
    // El mapa no tiene control propio del período: lo decide la gráfica
    expect(within(february).queryByRole('button', { name: /año/i })).not.toBeInTheDocument()
    expect(screen.getByText('Otro clic en Febrero vuelve al año completo')).toBeInTheDocument()

    const [luzMonths] = screen.getAllByRole('group', { name: 'Meses de 2026' })
    await user.click(within(luzMonths).getByRole('button', { name: /^Febrero 2026/ }))
    expect(onSearchChange).toHaveBeenLastCalledWith({ mes: undefined })

    view.rerender(<GeneralDashboardContent search={{}} onSearchChange={onSearchChange} />)
    expect(await findMap('2026')).toBeInTheDocument()
  })

  it('con luz y agua, el encabezado del mapa elige la red: Luz o Agua', async () => {
    const user = userEvent.setup()
    const onSearchChange = vi.fn()
    mockApi({ energy: energyCycles, headquarters: headquartersWithPanels, water: waterHeadquartersWithPipes })
    mockNetwork()
    mockWaterNetwork()
    renderPage(<GeneralDashboardContent search={{ mes: '2' }} onSearchChange={onSearchChange} />)

    const map = await findMap('Febrero 2026')
    const networks = await within(map).findByRole('group', { name: 'Red del mapa' })
    // Sin `red` en la URL: la eléctrica
    expect(within(networks).getByRole('button', { name: 'Luz' })).toHaveAttribute('aria-pressed', 'true')
    await user.click(within(networks).getByRole('button', { name: 'Agua' }))
    expect(onSearchChange).toHaveBeenLastCalledWith({ red: 'agua' })
  })

  it('en la red de agua, cada sede va con sus tuberías y el gasto de agua de su ciclo', async () => {
    mockApi({ energy: energyCycles, headquarters: headquartersWithPanels, water: waterHeadquartersWithPipes })
    const energy = mockNetwork()
    const { distribution, billing } = mockWaterNetwork()
    renderPage(<GeneralDashboardContent search={{ mes: '2', red: 'agua' }} onSearchChange={vi.fn()} />)

    const map = await findMap('Febrero 2026')
    expect(map).toHaveTextContent('Gasto de agua de cada sede y sus tuberías')
    expect(await within(map).findByRole('button', { name: /^Sede Sede Central: S\/80\.00 en agua/ })).toBeInTheDocument()
    expect(within(map).getByRole('button', { name: /^Sede Sede Arequipa: S\/32\.00 en agua/ })).toBeInTheDocument()
    // Su única tubería se lleva todo el gasto de agua de la sede
    expect(within(map).getByRole('button', { name: /^Tubería Ingreso Central: S\/80\.00 en agua/ })).toBeInTheDocument()
    // Los cargos de agua de cada ciclo con sus fechas exactas, y el consumo de cada tubería
    expect(billing).toHaveBeenCalledWith(199, '2026-02-01', '2026-02-28')
    expect(billing).toHaveBeenCalledWith(200, '2026-02-01', '2026-02-28')
    expect(distribution).toHaveBeenCalledWith(31, '2026-02-01', '2026-02-28')
    expect(distribution).toHaveBeenCalledWith(41, '2026-02-01', '2026-02-28')
    // Con la red de agua a la vista no se pide nada de la eléctrica
    expect(energy.billing).not.toHaveBeenCalled()
    expect(energy.consumption).not.toHaveBeenCalled()
  })

  it('en consumo, la red de agua va en m³', async () => {
    mockApi({ energy: energyCycles, headquarters: headquartersWithPanels, water: waterHeadquartersWithPipes })
    mockNetwork()
    mockWaterNetwork()
    renderPage(<GeneralDashboardContent search={{ mes: '2', red: 'agua', ver: 'consumo' }} onSearchChange={vi.fn()} />)

    const map = await findMap('Febrero 2026')
    // 20,000 litros = 20 m³, de 28 m³ entre las dos sedes
    expect(await within(map).findByRole('button', { name: /^Sede Sede Central: 20 m³, 71\.4%/ })).toBeInTheDocument()
  })

  it('sin tuberías no hay selector de red y el mapa queda en la eléctrica', async () => {
    mockApi({ energy: energyCycles, headquarters: headquartersWithPanels })
    mockNetwork()
    renderPage(<GeneralDashboardContent search={{ mes: '2', red: 'agua' }} onSearchChange={vi.fn()} />)

    const map = await findMap('Febrero 2026')
    expect(await within(map).findByRole('button', { name: /^Sede Sede Central: S\/600 en energía/ })).toBeInTheDocument()
    expect(within(map).queryByRole('group', { name: 'Red del mapa' })).not.toBeInTheDocument()
  })

  it('con el ciclo en curso, los cargos se piden con las fechas del ciclo entero, como el gráfico', async () => {
    // 20 de febrero: el ciclo de febrero de Central (1 al 28) sigue en curso; el de Arequipa ya cerró
    vi.setSystemTime(new Date(2026, 1, 20, 12))
    mockApi({ energy: energyCycles, headquarters: headquartersWithPanels })
    const { consumption, billing } = mockNetwork()
    renderPage(<GeneralDashboardContent search={{ mes: '2' }} onSearchChange={vi.fn()} />)

    const map = await findMap('Febrero 2026')
    // Un solo pedido de cargos por sede: por tramos, los S/600 del mock se sumarían tres veces
    expect(await within(map).findByRole('button', { name: /^Sede Sede Central: S\/600 en energía/ })).toBeInTheDocument()
    expect(billing).toHaveBeenCalledWith(199, '2026-02-01', '2026-02-28')
    expect(billing).toHaveBeenCalledWith(200, '2026-01-16', '2026-02-15')
    expect(billing).toHaveBeenCalledTimes(2)
    // El consumo sigue por tramos hasta hoy, como en el Mapa de Red
    expect(consumption).toHaveBeenCalledWith(199, 11, '2026-02-20', '2026-02-20')
  })

  it('en consumo el mapa va en kWh y no pide los cargos', async () => {
    mockApi({ energy: energyCycles, headquarters: headquartersWithPanels })
    const { billing } = mockNetwork()
    renderPage(<GeneralDashboardContent search={{ ver: 'consumo' }} onSearchChange={vi.fn()} />)

    const map = await findMap('2026')
    expect(await within(map).findByRole('button', { name: /^Sede Sede Central: 1,200 kWh/ })).toBeInTheDocument()
    expect(billing).not.toHaveBeenCalled()
  })

  it('al elegir otro mes en la gráfica, el mapa pasa a los ciclos de ese mes', async () => {
    const user = userEvent.setup()
    const onSearchChange = vi.fn()
    mockApi({ energy: energyCycles, headquarters: headquartersWithPanels })
    const { consumption } = mockNetwork()
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>
    const view = render(<GeneralDashboardContent search={{ mes: '2' }} onSearchChange={onSearchChange} />, { wrapper })

    const february = await findMap('Febrero 2026')
    await within(february).findByRole('button', { name: /^Sede Sede Central: S\/600/ })

    // Clic en enero en la fila de la luz: el mes va a la URL…
    const [luzMonths] = screen.getAllByRole('group', { name: 'Meses de 2026' })
    await user.click(within(luzMonths).getByRole('button', { name: /^Enero 2026/ }))
    expect(onSearchChange).toHaveBeenLastCalledWith({ mes: '1' })

    // …y el mapa pasa a enero: cada sede con su ciclo de enero
    view.rerender(<GeneralDashboardContent search={{ mes: '1' }} onSearchChange={onSearchChange} />)
    await findMap('Enero 2026')
    await waitFor(() => {
      expect(consumption).toHaveBeenCalledWith(199, 11, '2026-01-01', '2026-01-31')
      expect(consumption).toHaveBeenCalledWith(200, 21, '2025-12-16', '2026-01-15')
    })
  })

  it('con una sede, el mapa muestra sus tableros con sus puntos', async () => {
    const user = userEvent.setup()
    mockApi({ energy: energyCycles, headquarters: headquartersWithPanels })
    const { consumption } = mockNetwork()
    // Arequipa es la única sede de su departamento
    renderPage(<GeneralDashboardContent search={{ ubicacion: '4', mes: '2' }} onSearchChange={vi.fn()} />)

    const map = await findMap('Febrero 2026')
    expect(await within(map).findByRole('button', { name: /^Tablero TG-Arequipa: S\/240 en energía/ })).toBeInTheDocument()
    // 250 kWh × S/0.60 de la sede
    const bombas = within(map).getByRole('button', { name: /^Punto Bombas: S\/150 en energía/ })
    expect(consumption).toHaveBeenCalledWith(200, 21, '2026-02-01', '2026-02-28')

    // Sin panel de detalle: el clic resalta el punto
    await user.click(bombas)
    expect(bombas).toHaveAttribute('aria-pressed', 'true')
  })

  it('sin tableros en las sedes no hay mapa', async () => {
    mockApi()
    renderPage(<GeneralDashboardContent search={{}} onSearchChange={vi.fn()} />)

    await screen.findByRole('group', { name: 'Gasto total 2026' })
    expect(screen.queryByRole('heading', { name: /^Mapa de Red/ })).not.toBeInTheDocument()
  })

  it('con espacio, la gráfica y el mapa van uno al lado del otro', async () => {
    // El contenido mide 1300 px: más que SIDE_BY_SIDE_MIN_WIDTH
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ width: 1300 } as DOMRect)
    mockApi({ energy: energyCycles, headquarters: headquartersWithPanels })
    mockNetwork()
    renderPage(<GeneralDashboardContent search={{}} onSearchChange={vi.fn()} />)

    const map = await findMap('2026')
    const chart = screen.getByRole('heading', { name: /^Gasto por mes/ }).closest('section') as HTMLElement
    // Dos columnas de la misma fila: la gráfica en una y el mapa en la otra
    expect(chart.parentElement).toBe(map.parentElement)
    expect(chart.parentElement).toHaveClass('grid-cols-2')
  })

  it('sin espacio, el mapa va debajo de la gráfica', async () => {
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ width: 1000 } as DOMRect)
    mockApi({ energy: energyCycles, headquarters: headquartersWithPanels })
    mockNetwork()
    renderPage(<GeneralDashboardContent search={{}} onSearchChange={vi.fn()} />)

    const map = await findMap('2026')
    const chart = screen.getByRole('heading', { name: /^Gasto por mes/ }).closest('section') as HTMLElement
    expect(chart.parentElement).toBe(map.parentElement)
    expect(chart.parentElement).not.toHaveClass('grid-cols-2')
    expect(chart.compareDocumentPosition(map) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })
})
