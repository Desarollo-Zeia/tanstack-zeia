import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { RouterProvider, createMemoryHistory, createRouter } from '@tanstack/react-router'
import { routeTree } from '@/routeTree.gen'
import { requestToken } from '@/features/auth/api/request-token'
import type { AuthResponse } from '@/features/auth/types'
import { apiFetch } from '@/lib/api-client'
import { queryClient } from '@/lib/query-client'

// El árbol de rutas real: el guard de /energia/dashboard, el login y la página de destino.
vi.mock('@/features/auth/api/request-token', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/auth/api/request-token')>()),
  requestToken: vi.fn(),
}))

vi.mock('@/lib/api-client', () => ({ apiFetch: vi.fn() }))

// Chart.js necesita canvas, que jsdom no tiene.
vi.mock('react-chartjs-2', () => ({
  Line: () => <div data-testid="line-chart" />,
  Bar: () => <div data-testid="bar-chart" />,
}))

Object.defineProperty(window, 'matchMedia', {
  writable: true,
  value: vi.fn().mockImplementation((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  })),
})

// El router vuelve arriba al navegar; jsdom no implementa scrollTo.
Object.defineProperty(window, 'scrollTo', { writable: true, value: vi.fn() })

const AUTH: AuthResponse = {
  token: 'token-de-prueba',
  user: {
    id: 1,
    email: 'ana@zeia.com.pe',
    first_name: 'Ana',
    last_name: 'Pérez',
    companies: [],
    is_user_energy_monitoring: true,
    is_user_water_monitoring: false,
    energy_modules: [],
    water_modules: [],
    is_user_quality_air_auto: false,
    is_user_thermal_comfort: false,
  },
}

const SEDE = {
  id: 67,
  name: 'Sanna San Borja',
  is_active: true,
  electrical_panels: [
    { id: 33, name: 'Tablero TGE-TR1', is_active: true, type: 'trifasico', threads: 3 },
    { id: 34, name: 'Tablero General TG-RT', is_active: true, type: 'trifasico', threads: 3 },
  ],
}

const point = (id: number, name: string) => ({
  id,
  name,
  is_active: true,
  channel: 'channel 1',
  type: 'trifasico',
  key: name.toLowerCase(),
  capacity: '460v/2000A',
  hardware: 'Analizador',
  device: 'ADW300',
  dev_eui: '00956906000ab814',
  electrical_panel: 'TG-RT',
  location_reference: 'Sótano',
  installation_date: '2024-01-01',
})

// El enlace «Revisar alerta» del correo: ids entre comillas (como los escribe la app),
// un tablero y un punto que no son los primeros (sin el enlace se elegirían otros).
const ALERT_LINK =
  '/energia/dashboard/home?sede=%2267%22&panel=%2234%22&punto=%225%22&categoria=current&desde=2026-12-22&hasta=2026-12-22'

const LINK_FILTERS = {
  sede: '67',
  panel: '34',
  punto: '5',
  categoria: 'current',
  desde: '2026-12-22',
  hasta: '2026-12-22',
}

function mockApi() {
  vi.mocked(apiFetch).mockImplementation((async (path: string) => {
    if (path === '/user/headquarters/') return { count: 1, results: [SEDE] }
    if (path.includes('/devices/measurement-points/list/')) {
      return { count: 2, next: null, previous: null, results: [point(4, 'Ascensores'), point(5, 'Tomógrafo')] }
    }
    if (path.includes('/readings/graph')) return []
    return { count: 0, next: null, previous: null, results: [] }
  }) as typeof apiFetch)
}

function renderAt(url: string) {
  const router = createRouter({ routeTree, history: createMemoryHistory({ initialEntries: [url] }) })
  render(<RouterProvider router={router} />)
  return router
}

async function logIn(user: ReturnType<typeof userEvent.setup>) {
  await user.type(await screen.findByPlaceholderText('usuario@zeia.com.pe'), AUTH.user.email)
  await user.type(screen.getByPlaceholderText('••••••••'), 'clave-secreta')
  await user.click(screen.getByRole('button', { name: /iniciar sesión/i }))
}

/** La página quedó con los filtros del enlace: en los selectores, en la URL y en los datos pedidos. */
async function expectLinkFilters(router: ReturnType<typeof renderAt>) {
  await waitFor(() => {
    const selected = screen.getAllByRole('combobox').map((combo) => combo.textContent)
    expect(selected).toEqual(
      expect.arrayContaining(['Sanna San Borja', 'Tablero General TG-RT', 'Tomógrafo', 'Corriente'])
    )
  })
  const page = router.state.matches.find((match) => match.routeId === '/energia/dashboard/home')
  expect(page?.search).toMatchObject(LINK_FILTERS)
  expect(apiFetch).toHaveBeenCalledWith(
    expect.stringContaining('/headquarter/67/electrical_panel/34/measurement_points/5/readings?')
  )
}

describe('enlace a una pantalla del dashboard (p. ej. «Revisar alerta» del correo)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    queryClient.clear()
    mockApi()
    vi.mocked(requestToken).mockResolvedValue(AUTH)
  })

  it('sin sesión pide el login y, al entrar, abre la pantalla con los filtros del enlace', async () => {
    const user = userEvent.setup()
    const router = renderAt(ALERT_LINK)

    expect(await screen.findByRole('heading', { name: 'Bienvenido de nuevo' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/energia/login')
    expect(router.state.location.search).toEqual({ redirect: ALERT_LINK })
    // Sin sesión no se dibuja la página ni se piden datos.
    expect(apiFetch).not.toHaveBeenCalled()

    await logIn(user)

    await waitFor(() => expect(router.state.location.pathname).toBe('/energia/dashboard/home'))
    await expectLinkFilters(router)
    // El login no queda en el historial: «Atrás» no vuelve al formulario.
    expect(router.history.length).toBe(1)
  })

  it('con sesión abre la pantalla directo y acepta los ids sin comillas (sede=67)', async () => {
    localStorage.setItem('zeia-auth', JSON.stringify(AUTH))
    const router = renderAt(
      '/energia/dashboard/home?sede=67&panel=34&punto=5&categoria=current&desde=2026-12-22&hasta=2026-12-22'
    )

    await expectLinkFilters(router)
    expect(router.state.location.pathname).toBe('/energia/dashboard/home')
  })

  it('envía el token de alerta al backend y lo conserva al volver al dashboard', async () => {
    const user = userEvent.setup()
    const router = renderAt(`${ALERT_LINK}&alerta=token-firmado`)

    await screen.findByRole('heading', { name: 'Bienvenido de nuevo' })
    expect(router.state.location.search).toEqual({
      redirect: `${ALERT_LINK}&alerta=token-firmado`,
    })

    await logIn(user)

    await waitFor(() => expect(requestToken).toHaveBeenCalled())
    expect(vi.mocked(requestToken).mock.calls[0]?.[0]).toEqual({
      email: AUTH.user.email,
      password: 'clave-secreta',
      alerta: 'token-firmado',
    })
    await waitFor(() => expect(router.state.location.pathname).toBe('/energia/dashboard/home'))
    const page = router.state.matches.find((match) => match.routeId === '/energia/dashboard/home')
    expect(page?.search).toMatchObject({ ...LINK_FILTERS, alerta: 'token-firmado' })
  })

  it('sin token de alerta no lo envía al backend', async () => {
    const user = userEvent.setup()
    renderAt(ALERT_LINK)

    await screen.findByRole('heading', { name: 'Bienvenido de nuevo' })
    await logIn(user)

    await waitFor(() => expect(requestToken).toHaveBeenCalled())
    expect(vi.mocked(requestToken).mock.calls[0]?.[0]).toEqual({
      email: AUTH.user.email,
      password: 'clave-secreta',
    })
  })

  it('también protege las pantallas de agua', async () => {
    const router = renderAt('/energia/water/dashboard/panel?sede=%223%22')

    expect(await screen.findByRole('heading', { name: 'Bienvenido de nuevo' })).toBeInTheDocument()
    expect(router.state.location.search).toEqual({ redirect: '/energia/water/dashboard/panel?sede=%223%22' })
  })

  it('sin enlace, o con uno a otro sitio, el login sigue a la elección de perfil', async () => {
    const user = userEvent.setup()
    const router = renderAt('/energia/login?redirect=https%3A%2F%2Fotro.com%2Fenergia%2Fdashboard%2Fhome')

    await logIn(user)

    await waitFor(() => expect(router.state.location.pathname).toBe('/energia/roles'))
  })
})
