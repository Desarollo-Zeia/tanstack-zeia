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

// Chart.js no dibuja en jsdom: la gráfica «al año» se reemplaza por la lista de sus líneas.
vi.mock('react-chartjs-2', () => ({
  Line: ({ data, 'aria-label': label }: { data: { labels: string[]; datasets: Array<{ label: string; data: Array<number | null> }> }; 'aria-label'?: string }) => (
    <ul aria-label={label}>
      {data.datasets.map((d) => (
        <li key={d.label}>{`${d.label}: ${d.data.map((v) => v ?? '—').join(' ')}`}</li>
      ))}
    </ul>
  ),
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

/** La tarjeta (sección) de un título. */
function cardOf(heading: string | RegExp) {
  return screen.getByRole('heading', { name: heading }).closest('section')!
}

/** Espera a que cargue la tarjeta de un título. */
async function waitForCard(heading: string | RegExp) {
  return (await screen.findByRole('heading', { name: heading })).closest('section')!
}

/** Abre un filtro de la barra de arriba y elige una opción. */
async function pickFilter(user: ReturnType<typeof userEvent.setup>, filter: string, option: string | RegExp) {
  await user.click(within(screen.getByRole('group', { name: filter })).getByRole('combobox'))
  await user.click(screen.getByRole('option', { name: option }))
}

describe('GeneralDashboardContent', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    localStorage.clear()
    setSession()
  })

  describe('cabecera y cifras del año', () => {
    it('la cabecera dice de qué inmuebles y de qué año es, sin la lista de sedes ni los meses facturados', async () => {
      mockApi()
      renderPage(<GeneralDashboardContent search={{}} onSearchChange={vi.fn()} />)

      const hero = await screen.findByRole('region', { name: 'Gasto total · Todos los inmuebles · 2026' })
      expect(screen.getByRole('heading', { level: 1, name: 'Dashboard General' })).toBeInTheDocument()
      expect(hero).toHaveTextContent('Todos los inmuebles')
      expect(hero).toHaveTextContent('Lo que gastaron todos los inmuebles en 2026, luz y agua')
      // Luz S/1,750 + agua S/2,080, sin los meses al lado de la cifra
      expect(within(hero).getByRole('group', { name: 'Gasto total' })).toHaveTextContent('S/3,830')
      expect(hero).not.toHaveTextContent('ene–feb')
      // Solo el año en grande: ni «2 sedes: …» ni «2 de 12 meses facturados»
      expect(hero).not.toHaveTextContent('sedes:')
      expect(hero).not.toHaveTextContent('meses facturados')
      // La sede se elige en los filtros de arriba, no en el título
      expect(within(hero).queryByRole('button')).not.toBeInTheDocument()
    })

    it('junto al título muestra cuándo se actualizaron los datos', async () => {
      setSession({ is_user_water_monitoring: false })
      const updated = buildResponse({
        headquarterIds: [200],
        years: [
          {
            year: 2026,
            months: {
              1: { consumption: 400, amount: 200, calculatedAt: '2026-02-28T05:30:00' },
              2: { consumption: 300, amount: 150, calculatedAt: '2026-02-28T05:30:00' },
            },
          },
        ],
      })
      mockApi()
      vi.spyOn(yearlyApi, 'fetchConsumptionYearly').mockResolvedValue(updated)
      renderPage(<GeneralDashboardContent search={{ ubicacion: '4' }} onSearchChange={vi.fn()} />)

      const badge = await screen.findByRole('group', { name: 'Última actualización' })
      expect(badge).toHaveTextContent('hace')
      expect(badge).toHaveTextContent('28 feb 2026, 05:30')
      expect(badge).toHaveAttribute('title', expect.stringContaining('05:30'))
    })

    it('las cifras van en tarjetas: consumo y monto de cada servicio, y el número de inmuebles', async () => {
      mockApi()
      renderPage(<GeneralDashboardContent search={{}} onSearchChange={vi.fn()} />)

      expect(await screen.findByRole('group', { name: 'Consumo total de luz' })).toHaveTextContent('2,800 kWh')
      expect(screen.getByRole('group', { name: 'Consumo total de agua' })).toHaveTextContent('260 m³')
      expect(screen.getByRole('group', { name: 'Monto total de luz' })).toHaveTextContent('S/1,750')
      expect(screen.getByRole('group', { name: 'Monto total de agua' })).toHaveTextContent('S/2,080')
      expect(screen.getByRole('group', { name: 'Número de inmuebles' })).toHaveTextContent('2')
      // Cuánto del gasto es de cada servicio, debajo del total
      const shares = screen.getByRole('group', { name: 'Parte del gasto de cada servicio' })
      expect(shares).toHaveTextContent('Luz 46% del gasto')
      expect(shares).toHaveTextContent('Agua 54% del gasto')
      // Con 2 meses no hay promedio por mes: sería casi el mismo mes
      expect(screen.getByRole('group', { name: 'Gasto total' })).not.toHaveTextContent('al mes')
    })

    it('el ciclo en curso no se avisa en la cabecera: la distribución lo marca y no lo compara', async () => {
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

      const luz = await screen.findByRole('table', { name: 'Luz: distribución de 2026' })
      const [, , february] = within(luz).getAllByRole('row')
      expect(february).toHaveTextContent('Febrero')
      expect(february).toHaveTextContent('en curso')
      expect(february).not.toHaveTextContent('%')
      expect(screen.getByRole('region', { name: /^Gasto total/ })).not.toHaveTextContent('sigue abierto')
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

    it('con un solo servicio muestra solo ese, sin selector «Luz | Agua»', async () => {
      setSession({ is_user_water_monitoring: false })
      mockApi()
      renderPage(<GeneralDashboardContent search={{}} onSearchChange={vi.fn()} />)

      expect(await screen.findByRole('group', { name: 'Monto total de luz' })).toHaveTextContent('S/1,750')
      expect(screen.getAllByRole('group', { name: /meses de 2026/ })).toHaveLength(1)
      expect(waterHeadquartersApi.fetchWaterHeadquarters).not.toHaveBeenCalled()
      // Las tarjetas no hablan del agua
      expect(screen.queryByRole('group', { name: /de agua$/ })).not.toBeInTheDocument()
      expect(screen.queryByRole('group', { name: 'Servicio' })).not.toBeInTheDocument()
      expect(screen.queryByRole('group', { name: 'Parte del gasto de cada servicio' })).not.toBeInTheDocument()
    })

    it('el consumo de luz lleva al Mapa de Red con las mismas sedes que se ven aquí', async () => {
      mockApi()
      const view = renderPage(<GeneralDashboardContent search={{}} onSearchChange={vi.fn()} />)

      // Todas las sedes aquí → todas las sedes en el mapa
      const luz = await screen.findByRole('group', { name: 'Consumo total de luz' })
      expect(within(luz).getByRole('link', { name: /Ver dónde se consume/ })).toHaveAttribute(
        'href',
        '/energia/dashboard/mapa?sede=todas&periodo=mes'
      )
      // El agua no tiene mapa
      expect(within(screen.getByRole('group', { name: 'Consumo total de agua' })).queryByRole('link')).not.toBeInTheDocument()

      // Una sola sede a la vista (Arequipa es la única de su departamento): el mapa abre esa
      view.unmount()
      renderPage(<GeneralDashboardContent search={{ ubicacion: '4' }} onSearchChange={vi.fn()} />)
      const luzArequipa = await screen.findByRole('group', { name: 'Consumo total de luz' })
      expect(within(luzArequipa).getByRole('link', { name: /Ver dónde se consume/ })).toHaveAttribute(
        'href',
        '/energia/dashboard/mapa?sede=200&periodo=mes'
      )
    })

    it('con un mes elegido, el enlace al Mapa de Red sigue siendo el del mes en curso', async () => {
      mockApi()
      renderPage(<GeneralDashboardContent search={{ mes: '2' }} onSearchChange={vi.fn()} />)

      const luz = await screen.findByRole('group', { name: 'Consumo total de luz' })
      expect(within(luz).getByRole('link', { name: /Ver dónde se consume/ })).toHaveAttribute(
        'href',
        '/energia/dashboard/mapa?sede=todas&periodo=mes'
      )
      expect(screen.queryByRole('link', { name: /en el Mapa de Red/ })).not.toBeInTheDocument()
    })
  })

  describe('gráficas por mes', () => {
    it('en S/, cada servicio va en su gráfica (ya no en la misma barra), con su consumo al pasar el mouse', async () => {
      mockApi()
      renderPage(<GeneralDashboardContent search={{}} onSearchChange={vi.fn()} />)

      expect(await screen.findByRole('heading', { name: 'Evolución del gasto en luz y agua' })).toBeInTheDocument()
      const luz = screen.getByRole('group', { name: 'Luz: meses de 2026' })
      const agua = screen.getByRole('group', { name: 'Agua: meses de 2026' })
      expect(within(luz).getByRole('button', { name: /^Febrero 2026/ })).toHaveAccessibleName('Febrero 2026: Luz: S/1,050 (1,400 kWh)')
      expect(within(agua).getByRole('button', { name: /^Febrero 2026/ })).toHaveAccessibleName('Febrero 2026: Agua: S/1,040 (130 m³)')
    })

    it('en consumo, cada servicio va en su gráfica y en su unidad, con el monto al pasar el mouse', async () => {
      mockApi()
      renderPage(<GeneralDashboardContent search={{ ver: 'consumo' }} onSearchChange={vi.fn()} />)

      expect(await screen.findByRole('heading', { name: 'Evolución del consumo en luz y agua' })).toBeInTheDocument()
      expect(within(screen.getByRole('group', { name: 'Luz: meses de 2026' })).getByRole('button', { name: /^Febrero 2026/ })).toHaveAccessibleName(
        'Febrero 2026: Luz: 1,400 kWh (S/1,050)'
      )
      expect(within(screen.getByRole('group', { name: 'Agua: meses de 2026' })).getByRole('button', { name: /^Febrero 2026/ })).toHaveAccessibleName(
        'Febrero 2026: Agua: 130 m³ (S/1,040)'
      )
    })

    it('el selector «S/ | Consumo» cambia lo que muestran las gráficas', async () => {
      const user = userEvent.setup()
      const onSearchChange = vi.fn()
      mockApi()
      renderPage(<GeneralDashboardContent search={{}} onSearchChange={onSearchChange} />)

      await screen.findByRole('group', { name: 'Gasto total' })
      await user.click(screen.getByRole('button', { name: 'Consumo' }))
      expect(onSearchChange).toHaveBeenLastCalledWith({ ver: 'consumo' })
    })

    it('sin mes en la URL no hay mes elegido; un clic elige el mes y otro clic lo suelta', async () => {
      const user = userEvent.setup()
      const onSearchChange = vi.fn()
      mockApi()
      const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
      const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>
      const view = render(<GeneralDashboardContent search={{}} onSearchChange={onSearchChange} />, { wrapper })

      const luzMonths = await screen.findByRole('group', { name: 'Luz: meses de 2026' })
      const february = within(luzMonths).getByRole('button', { name: /^Febrero 2026/ })
      expect(february).toHaveAttribute('aria-pressed', 'false')

      await user.click(february)
      expect(onSearchChange).toHaveBeenLastCalledWith({ mes: '2' })

      view.rerender(<GeneralDashboardContent search={{ mes: '2' }} onSearchChange={onSearchChange} />)
      const selected = within(screen.getByRole('group', { name: 'Luz: meses de 2026' })).getByRole('button', { name: /^Febrero 2026/ })
      expect(selected).toHaveAttribute('aria-pressed', 'true')
      await user.click(selected)
      expect(onSearchChange).toHaveBeenLastCalledWith({ mes: undefined })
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

      const months = await screen.findByRole('group', { name: 'Luz: meses de 2026' })
      expect(within(months).getByRole('button', { name: /^Enero 2026/ })).toHaveAccessibleName('Enero 2026: en S/')
      expect(screen.queryByText(/Sin ciclo de facturación · ene/)).not.toBeInTheDocument()
      expect(screen.getByText('Luz: ene–mar con monto en otra moneda')).toBeInTheDocument()
    })
  })

  describe('filtros', () => {
    it('sin sidebar, los módulos están en el menú «Módulos» de la barra, como en el Mapa de Red', async () => {
      const user = userEvent.setup()
      mockApi()
      renderPage(<GeneralDashboardContent search={{}} onSearchChange={vi.fn()} />)

      await screen.findByRole('group', { name: 'Gasto total' })
      await user.click(screen.getByRole('button', { name: /Módulos/ }))
      expect(within(screen.getByRole('navigation')).getByRole('link', { name: /Mapa de Red/ })).toBeInTheDocument()
    })

    it('arriba se eligen la ubicación y el inmueble', async () => {
      const user = userEvent.setup()
      const onSearchChange = vi.fn()
      mockApi()
      renderPage(<GeneralDashboardContent search={{ mes: '2' }} onSearchChange={onSearchChange} />)

      await screen.findByRole('group', { name: 'Gasto total' })
      expect(within(screen.getByRole('group', { name: 'Ubicación' })).getByRole('combobox')).toHaveTextContent('Todas')
      expect(within(screen.getByRole('group', { name: 'Inmuebles' })).getByRole('combobox')).toHaveTextContent('Todos los inmuebles')

      await pickFilter(user, 'Inmuebles', 'Sede Arequipa')
      expect(onSearchChange).toHaveBeenLastCalledWith({ sede: '200', mes: undefined })

      // Otra ubicación: todos sus inmuebles
      await pickFilter(user, 'Ubicación', 'Lima')
      expect(onSearchChange).toHaveBeenLastCalledWith({ ubicacion: '15', sede: undefined, mes: undefined })
    })

    it('con una ubicación elegida, el filtro de inmuebles lista solo los suyos', async () => {
      const user = userEvent.setup()
      mockApi()
      renderPage(<GeneralDashboardContent search={{ ubicacion: '15' }} onSearchChange={vi.fn()} />)

      await screen.findByRole('group', { name: 'Gasto total' })
      await user.click(within(screen.getByRole('group', { name: 'Inmuebles' })).getByRole('combobox'))
      expect(screen.getAllByRole('option').map((o) => o.textContent)).toEqual(['Todos los inmuebles', 'Sede Central'])
    })

    it('el año siempre se ve y se elige en su selector', async () => {
      const user = userEvent.setup()
      const onSearchChange = vi.fn()
      const withPrevious = buildResponse({
        headquarterIds: [199, 200],
        years: [
          { year: 2025, months: { 1: month([{ id: 199, consumption: 800, amount: 400 }]) } },
          { year: 2026, months: { 1: month([{ id: 199, consumption: 1000, amount: 500 }]) } },
        ],
      })
      mockApi({ energy: withPrevious })
      renderPage(<GeneralDashboardContent search={{}} onSearchChange={onSearchChange} />)

      await screen.findByRole('group', { name: 'Gasto total' })
      expect(within(screen.getByRole('group', { name: 'Año' })).getByRole('combobox')).toHaveTextContent('2026')
      await pickFilter(user, 'Año', '2025')
      expect(onSearchChange).toHaveBeenLastCalledWith({ anio: '2025', mes: undefined })
    })

    it('con un año siguiente en los datos, por defecto muestra Año Perú y el año en curso, no el siguiente', async () => {
      const currentYear = new Date().getFullYear()
      setSession({ companies: [{ id: 3, name: 'Scotiabank', role: 'admin' }], is_user_water_monitoring: false })
      const withNextYear = buildResponse({
        headquarterIds: [199, 200],
        years: [
          { year: currentYear, months: { 1: month([{ id: 199, consumption: 1000, amount: 500 }]) } },
          { year: currentYear + 1, months: { 1: month([{ id: 199, consumption: 200, amount: 100 }]) } },
        ],
      })
      mockApi({ energy: withNextYear })
      renderPage(<GeneralDashboardContent search={{}} onSearchChange={vi.fn()} />)

      const hero = await screen.findByRole('region', { name: `Gasto total · Todos los inmuebles · ${currentYear}` })
      expect(hero).toBeInTheDocument()
      expect(within(screen.getByRole('group', { name: 'Año' })).getByRole('combobox')).toHaveTextContent(String(currentYear))
      const switcher = screen.getByRole('group', { name: 'Tipo de calendario' })
      expect(within(switcher).getByRole('button', { name: /Año Perú/ })).toHaveAttribute('aria-pressed', 'true')
      expect(within(switcher).getByRole('button', { name: /Año Toronto/ })).toHaveAttribute('aria-pressed', 'false')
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

    it('con un solo inmueble no hay nada que elegir: sin filtros de ubicación ni de inmueble', async () => {
      const one: HeadquartersResponse = { count: 1, results: [energyHeadquarters.results[1]] }
      setSession({ is_user_water_monitoring: false })
      mockApi({ headquarters: one })
      renderPage(<GeneralDashboardContent search={{}} onSearchChange={vi.fn()} />)

      const hero = await screen.findByRole('region', { name: 'Gasto total · Sede Arequipa · 2026' })
      expect(hero).toHaveTextContent('Lo que gastó Sede Arequipa en 2026')
      expect(screen.queryByRole('group', { name: 'Ubicación' })).not.toBeInTheDocument()
      expect(screen.queryByRole('group', { name: 'Inmuebles' })).not.toBeInTheDocument()
      expect(screen.getByRole('group', { name: 'Año' })).toBeInTheDocument()
    })

    it('sin ciclos en la sede elegida, igual se puede cambiar de inmueble', async () => {
      mockApi()
      vi.spyOn(yearlyApi, 'fetchConsumptionYearly').mockResolvedValue(buildResponse({ headquarterIds: [200], years: [] }))
      renderPage(<GeneralDashboardContent search={{ sede: '200' }} onSearchChange={vi.fn()} />)

      expect(await screen.findByText('Todavía no hay ciclos de facturación para esta selección.')).toBeInTheDocument()
      expect(within(screen.getByRole('group', { name: 'Inmuebles' })).getByRole('combobox')).toHaveTextContent('Sede Arequipa')
    })
  })

  describe('TOP de inmuebles', () => {
    it('ordena los inmuebles de cada servicio con su monto y su consumo, sin pedir tableros ni cargos', async () => {
      const user = userEvent.setup()
      const distribution = vi.spyOn(consumptionApi, 'fetchConsumptionDistribution')
      const charges = vi.spyOn(billingCalculateApi, 'fetchBillingCalculate')
      mockApi()
      renderPage(<GeneralDashboardContent search={{}} onSearchChange={vi.fn()} />)

      // Luz: Central S/500 + S/900, Arequipa S/200 + S/150
      await screen.findByRole('heading', { name: 'TOP 2 · Inmuebles con mayor gasto · 2026' })
      const card = cardOf('TOP 2 · Inmuebles con mayor gasto · 2026')
      expect(card).toHaveTextContent('Sede Central es el 80% del total · gastó 4× lo de Sede Arequipa')
      const luz = within(card).getAllByRole('listitem')
      expect(luz[0]).toHaveTextContent('Sede Central')
      expect(luz[0]).toHaveTextContent('S/1,400')
      expect(luz[0]).toHaveTextContent('2,100 kWh')
      expect(luz[1]).toHaveTextContent('S/350')

      // El agua, en el mismo TOP: Arequipa S/640 + S/720 va primero
      await user.click(within(card).getByRole('button', { name: 'Agua' }))
      const agua = within(within(card).getByRole('list', { name: 'Agua: inmuebles con mayor gasto' })).getAllByRole('listitem')
      expect(agua[0]).toHaveTextContent('Sede Arequipa')
      expect(agua[0]).toHaveTextContent('S/1,360')
      expect(agua[0]).toHaveTextContent('170 m³')
      expect(distribution).not.toHaveBeenCalled()
      expect(charges).not.toHaveBeenCalled()
    })

    it('cada tarjeta tiene su selector «Luz | Agua»: cambiar una no cambia las demás', async () => {
      const user = userEvent.setup()
      mockApi()
      renderPage(<GeneralDashboardContent search={{}} onSearchChange={vi.fn()} />)

      const top = (await screen.findByRole('heading', { name: /^TOP 2/ })).closest('section')!
      await user.click(within(top).getByRole('button', { name: 'Agua' }))
      expect(within(top).getByRole('list', { name: 'Agua: inmuebles con mayor gasto' })).toBeInTheDocument()
      expect(screen.getByRole('table', { name: 'Luz: distribución de 2026' })).toBeInTheDocument()
      expect(screen.getByRole('table', { name: 'Hallazgos de luz 2026' })).toBeInTheDocument()
    })

    it('empieza por el servicio del header (Energía o Agua)', async () => {
      localStorage.setItem('zeia-resource', 'water')
      mockApi()
      renderPage(<GeneralDashboardContent search={{}} onSearchChange={vi.fn()} />)

      expect(await screen.findByRole('list', { name: 'Agua: inmuebles con mayor gasto' })).toBeInTheDocument()
      expect(screen.getByRole('table', { name: 'Agua: distribución de 2026' })).toBeInTheDocument()
    })

    it('con un mes elegido, el TOP es de ese mes y un clic en un inmueble lo elige sin perder el mes', async () => {
      const user = userEvent.setup()
      const onSearchChange = vi.fn()
      mockApi()
      renderPage(<GeneralDashboardContent search={{ mes: '2' }} onSearchChange={onSearchChange} />)

      // Febrero: Central S/900, Arequipa S/150
      await screen.findByRole('heading', { name: 'TOP 2 · Inmuebles con mayor gasto · Febrero 2026' })
      const card = cardOf('TOP 2 · Inmuebles con mayor gasto · Febrero 2026')
      expect(card).toHaveTextContent('S/900')
      expect(card).toHaveTextContent('S/150')
      await user.click(within(card).getByRole('button', { name: /Sede Central/ }))
      expect(onSearchChange).toHaveBeenLastCalledWith({ sede: '199', mes: '2' })
    })

    it('en consumo, ordena por consumo y muestra el monto debajo', async () => {
      mockApi()
      renderPage(<GeneralDashboardContent search={{ ver: 'consumo' }} onSearchChange={vi.fn()} />)

      await screen.findByRole('heading', { name: 'TOP 2 · Inmuebles con mayor consumo · 2026' })
      const [central] = within(screen.getByRole('list', { name: 'Luz: inmuebles con mayor consumo' })).getAllByRole('listitem')
      expect(central).toHaveTextContent('2,100 kWh')
      expect(central).toHaveTextContent('S/1,400')
    })

    it('con un inmueble, el TOP es de sus meses y un clic elige el mes', async () => {
      const user = userEvent.setup()
      const onSearchChange = vi.fn()
      mockApi()
      renderPage(<GeneralDashboardContent search={{ ubicacion: '4' }} onSearchChange={onSearchChange} />)

      // Arequipa, luz: enero S/200 y febrero S/150
      await screen.findByRole('heading', { name: 'TOP 2 · Meses con mayor gasto · 2026' })
      const card = cardOf('TOP 2 · Meses con mayor gasto · 2026')
      expect(card).toHaveTextContent('Enero es el 57% del año')
      const [first] = within(card).getAllByRole('listitem')
      expect(first).toHaveTextContent('Enero')
      expect(first).toHaveTextContent('S/200')
      await user.click(within(first).getByRole('button'))
      expect(onSearchChange).toHaveBeenLastCalledWith({ mes: '1' })
    })
  })

  describe('distribución del año', () => {
    it('cada mes con su consumo, su monto y su período; un clic en el mes lo elige', async () => {
      const user = userEvent.setup()
      const onSearchChange = vi.fn()
      mockApi()
      renderPage(<GeneralDashboardContent search={{ ubicacion: '4' }} onSearchChange={onSearchChange} />)

      expect(await screen.findByRole('heading', { name: 'Distribución de consumo en el año 2026' })).toBeInTheDocument()
      const luz = screen.getByRole('table', { name: 'Luz: distribución de 2026' })
      const [header, january, february] = within(luz).getAllByRole('row')
      expect(header).toHaveTextContent('Consumo en kWh')
      expect(header).toHaveTextContent('Monto en S/')
      expect(january).toHaveTextContent('Enero')
      expect(february).toHaveTextContent('300 kWh')
      expect(february).toHaveTextContent('S/150')
      expect(february).toHaveTextContent('1 feb – 28 feb')
      await user.click(within(february).getByRole('button', { name: 'Febrero' }))
      expect(onSearchChange).toHaveBeenLastCalledWith({ mes: '2' })

      // El agua, en la misma tarjeta
      await user.click(within(cardOf('Distribución de consumo en el año 2026')).getByRole('button', { name: 'Agua' }))
      expect(screen.getByRole('table', { name: 'Agua: distribución de 2026' })).toHaveTextContent('90 m³')
    })

    it('con varios inmuebles, suma los inmuebles de cada mes', async () => {
      mockApi()
      renderPage(<GeneralDashboardContent search={{}} onSearchChange={vi.fn()} />)

      const luz = await screen.findByRole('table', { name: 'Luz: distribución de 2026' })
      const [, , february] = within(luz).getAllByRole('row')
      expect(february).toHaveTextContent('1,400 kWh')
      expect(february).toHaveTextContent('S/1,050')
    })
  })

  describe('hallazgos', () => {
    it('con varios inmuebles, dice cuál consume más y cuál subió más de un mes a otro; un clic elige el inmueble', async () => {
      const user = userEvent.setup()
      const onSearchChange = vi.fn()
      mockApi()
      renderPage(<GeneralDashboardContent search={{}} onSearchChange={onSearchChange} />)

      expect(await screen.findByRole('heading', { name: /Hallazgos detectados del 2026/ })).toBeInTheDocument()
      const [, top, rise] = within(screen.getByRole('table', { name: 'Hallazgos de luz 2026' })).getAllByRole('row')
      // Central: 2,100 de 2,800 kWh; enero S/500 → febrero S/900
      expect(top).toHaveTextContent('Sede Central')
      expect(top).toHaveTextContent('Luz')
      expect(top).toHaveTextContent('Es el inmueble con mayor consumo: 2,100 kWh, el 75% del total')
      expect(rise).toHaveTextContent('Febrero facturó S/400 más que enero (+80.0%)')
      await user.click(within(rise).getByRole('button', { name: 'Sede Central' }))
      expect(onSearchChange).toHaveBeenLastCalledWith({ sede: '199', mes: undefined })
    })

    it('con un inmueble, habla de sus meses', async () => {
      mockApi()
      renderPage(<GeneralDashboardContent search={{ ubicacion: '4' }} onSearchChange={vi.fn()} />)

      // Arequipa, luz: enero S/200 → febrero S/150
      const table = await screen.findByRole('table', { name: 'Hallazgos de luz 2026' })
      expect(table).toHaveTextContent('Febrero facturó S/50.00 menos que enero (−25.0%)')
    })
  })

  it('con montos en dos monedas, el total va en la principal y los demás van aparte con sus meses', async () => {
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
    // $1,200 (nov–dic), sin rótulo de meses al lado; los S/ de mar–may no se suman
    expect(total).toHaveTextContent('$1,200')
    expect(total).not.toHaveTextContent('nov–dic')
    expect(total).toHaveTextContent('+ S/60.00 (mar–may) en otra moneda: no se suma al total')
    // Un solo mes cerrado en $: sin promedio por mes
    expect(total).not.toHaveTextContent('al mes')
    expect(cardOf('TOP 2 · Meses con mayor gasto · 2026')).toHaveTextContent('Noviembre es el 75% del total en $')
    // Las tarjetas solo llevan la cifra, sin los meses al lado
    const consumption = screen.getByRole('group', { name: 'Consumo total de luz' })
    expect(consumption).toHaveTextContent('1,600 kWh')
    expect(consumption).not.toHaveTextContent('5 meses')
    const amount = screen.getByRole('group', { name: 'Monto total de luz' })
    expect(amount).toHaveTextContent('$1,200')
    expect(amount).not.toHaveTextContent('nov–dic')
  })
  describe('comparación entre años', () => {
    // Dos años por sede: 2025 y 2026 (enero y febrero).
    const twoYears = buildResponse({
      headquarterIds: [199, 200],
      years: [
        {
          year: 2025,
          months: {
            1: month([
              { id: 199, consumption: 800, amount: 400 },
              { id: 200, consumption: 900, amount: 450 },
            ]),
            2: month([
              { id: 199, consumption: 1000, amount: 800 },
              { id: 200, consumption: 350, amount: 175 },
            ]),
          },
        },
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

    beforeEach(() => setSession({ is_user_water_monitoring: false }))

    it('una línea por año, por defecto el año que se ve y los anteriores, en el consumo', async () => {
      mockApi({ energy: twoYears })
      renderPage(<GeneralDashboardContent search={{}} onSearchChange={vi.fn()} />)

      const chart = await screen.findByRole('list', { name: /^Consumo de luz al año en kWh/ })
      expect(chart).toHaveTextContent('2025: 1700 1350')
      expect(chart).toHaveTextContent('2026: 1400 1400')
    })

    it('los años y la medida se eligen en la tarjeta y van en la URL', async () => {
      const user = userEvent.setup()
      const onSearchChange = vi.fn()
      mockApi({ energy: twoYears })
      renderPage(<GeneralDashboardContent search={{}} onSearchChange={onSearchChange} />)

      const card = await waitForCard(/^Consumo de luz al año en kWh/)
      await user.click(within(card).getByRole('button', { name: /^Años a comparar/ }))
      await user.click(within(card).getByRole('checkbox', { name: '2025' }))
      expect(onSearchChange).toHaveBeenLastCalledWith({ anios: '2026' })

      // Con todos los inmuebles no hay tarifa
      expect(within(card).queryByRole('button', { name: 'S/ por kWh' })).not.toBeInTheDocument()
      expect(within(card).queryByRole('button', { name: 'Año Toronto' })).not.toBeInTheDocument()
    })

    it('con un inmueble, S/ por kWh es el monto del mes entre su consumo', async () => {
      const user = userEvent.setup()
      const onSearchChange = vi.fn()
      mockApi({ energy: twoYears })
      renderPage(<GeneralDashboardContent search={{ sede: '200', medida: 'unitario', anios: '2026' }} onSearchChange={onSearchChange} />)

      const chart = await screen.findByRole('list', { name: /^Costo de luz por kWh al año/ })
      // Arequipa sola: ene 2026: 200 / 400 = 0.5; feb: 150 / 300 = 0.5
      expect(chart).toHaveTextContent('2026: 0.5 0.5')
      await user.click(within(cardOf(/^Costo de luz por kWh al año/)).getByRole('button', { name: 'kWh' }))
      expect(onSearchChange).toHaveBeenLastCalledWith({ medida: undefined })
    })

    it('con todos los inmuebles, una URL con S/ por kWh muestra el consumo', async () => {
      mockApi({ energy: twoYears })
      renderPage(<GeneralDashboardContent search={{ medida: 'unitario' }} onSearchChange={vi.fn()} />)

      expect(await screen.findByRole('list', { name: /^Consumo de luz al año en kWh/ })).toBeInTheDocument()
    })

    it('el TOP de variación ordena los inmuebles por la diferencia de consumo, subidas y bajadas', async () => {
      const user = userEvent.setup()
      const onSearchChange = vi.fn()
      mockApi({ energy: twoYears })
      renderPage(<GeneralDashboardContent search={{}} onSearchChange={onSearchChange} />)

      const list = await screen.findByRole('list', { name: 'Luz: inmuebles con mayor variación de consumo' })
      const rows = within(list).getAllByRole('button')
      // Arequipa: 700 vs 1,250 (−550); Central: 2,100 vs 1,800 (+300)
      expect(rows[0]).toHaveTextContent('Sede Arequipa')
      expect(rows[0]).toHaveTextContent('−550 kWh')
      expect(rows[0]).toHaveTextContent('−S/275')
      expect(rows[1]).toHaveTextContent('Sede Central')
      expect(rows[1]).toHaveTextContent('+300 kWh')
      expect(screen.getByRole('heading', { name: 'TOP 10 · Mayor variación entre 2025/2026' })).toBeInTheDocument()

      await user.click(rows[1])
      expect(onSearchChange).toHaveBeenLastCalledWith({ sede: '199', mes: undefined })
    })

    it('con un mes elegido, el TOP de variación compara solo ese mes', async () => {
      mockApi({ energy: twoYears })
      renderPage(<GeneralDashboardContent search={{ mes: '1' }} onSearchChange={vi.fn()} />)

      const list = await screen.findByRole('list', { name: 'Luz: inmuebles con mayor variación de consumo' })
      const rows = within(list).getAllByRole('button')
      // Enero: Arequipa 400 vs 900 (−500), Central 1,000 vs 800 (+200)
      expect(rows[0]).toHaveTextContent('−500 kWh')
      expect(rows[1]).toHaveTextContent('+200 kWh')
    })
  })

  describe('Año Toronto (solo Scotiabank)', () => {
    const one: HeadquartersResponse = { count: 1, results: [energyHeadquarters.results[1]] }

    it('solo aparece para la cuenta de Scotiabank', async () => {
      setSession({ companies: [{ id: 3, name: 'Oechsle', role: 'admin' }] })
      mockApi()
      renderPage(<GeneralDashboardContent search={{}} onSearchChange={vi.fn()} />)
      await screen.findByRole('group', { name: 'Gasto total' })
      expect(screen.queryByRole('group', { name: 'Tipo de calendario' })).not.toBeInTheDocument()
    })

    it('con Scotiabank muestra Año Perú | Año Toronto y al cambiarlo actualiza la URL', async () => {
      const user = userEvent.setup()
      const onSearchChange = vi.fn()
      setSession({ companies: [{ id: 3, name: 'Scotiabank', role: 'admin' }] })
      mockApi()
      renderPage(<GeneralDashboardContent search={{}} onSearchChange={onSearchChange} />)

      const switcher = await screen.findByRole('group', { name: 'Tipo de calendario' })
      const peru = within(switcher).getByRole('button', { name: /Año Perú/ })
      const toronto = within(switcher).getByRole('button', { name: /Año Toronto/ })
      expect(peru).toHaveAttribute('aria-pressed', 'true')
      expect(toronto).toHaveAttribute('aria-pressed', 'false')

      await user.click(toronto)
      expect(onSearchChange).toHaveBeenLastCalledWith({
        calendario: 'toronto',
        anio: undefined,
        mes: undefined,
        anios: undefined,
      })
    })

    it('en Año Toronto pide year_type=fiscal y muestra el año fiscal nov–oct (2025/26)', async () => {
      setSession({ companies: [{ id: 3, name: 'Scotiabank', role: 'admin' }], is_user_water_monitoring: false })
      const fiscal = buildResponse({
        headquarterIds: [200],
        yearType: 'fiscal',
        years: [
          { year: 2025, months: { 11: { consumption: 300, amount: 150 } } },
          {
            year: 2026,
            months: {
              11: { consumption: 400, amount: 200 },
              12: { consumption: 300, amount: 150 },
              1: { consumption: 350, amount: 175 },
            },
          },
        ],
      })
      vi.spyOn(headquartersApi, 'fetchHeadquarters').mockResolvedValue(one)
      const spy = vi.spyOn(yearlyApi, 'fetchConsumptionYearly').mockImplementation(async (_resource, scope, options) => {
        if (scope.kind === 'headquarter' && options?.year) {
          return buildResponse({ headquarterIds: [scope.headquarterId], years: [], yearType: 'fiscal' })
        }
        return fiscal
      })

      renderPage(<GeneralDashboardContent search={{ calendario: 'toronto' }} onSearchChange={vi.fn()} />)

      const hero = await screen.findByRole('region', { name: 'Gasto total · Sede Arequipa · 2025/26' })
      expect(hero).toHaveTextContent('Lo que gastó Sede Arequipa en 2025/26')
      expect(spy).toHaveBeenCalledWith('energy', { kind: 'headquarter', headquarterId: 200 }, { yearType: 'fiscal' })
      expect(within(screen.getByRole('group', { name: 'Año' })).getByRole('combobox')).toHaveTextContent('2025/26')
      expect(screen.getByRole('group', { name: 'Tipo de calendario' })).toBeInTheDocument()

      const months = screen.getByRole('group', { name: 'Luz: meses de 2025/26' })
      const buttons = within(months).getAllByRole('button')
      expect(buttons[0]).toHaveAccessibleName(/^Noviembre 2025/)
      expect(buttons[1]).toHaveAccessibleName(/^Diciembre 2025/)
      expect(buttons[2]).toHaveAccessibleName(/^Enero 2026/)

      expect(screen.getByRole('table', { name: 'Luz: distribución de 2025/26' })).toBeInTheDocument()
      expect(screen.getByRole('columnheader', { name: 'vs 2024/25' })).toBeInTheDocument()
    })

    it('sin Scotiabank, una URL con calendario=toronto se ignora y usa el año calendario', async () => {
      setSession({ is_user_water_monitoring: false })
      const spy = mockApi()
      renderPage(<GeneralDashboardContent search={{ calendario: 'toronto' }} onSearchChange={vi.fn()} />)

      const hero = await screen.findByRole('region', { name: 'Gasto total · Todos los inmuebles · 2026' })
      expect(hero).toBeInTheDocument()
      expect(spy).toHaveBeenCalledWith('energy', { kind: 'enterprise', enterpriseId: 34, headquarterIds: [199, 200] })
    })
  })
})
