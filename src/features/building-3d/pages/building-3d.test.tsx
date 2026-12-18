import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ReactNode } from 'react'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { Headquarter } from '@/features/dashboard/types'
import type { Building3dViewProps } from '../components/three/building-3d-view'
import { SANNA_MODEL } from '../fixtures'
import { Building3dPage } from './building-3d'

// ─── La URL: un store mínimo para que navegar vuelva a dibujar la página ────
const { router, state } = vi.hoisted(() => {
  let search: Record<string, string | undefined> = {}
  const listeners = new Set<() => void>()
  return {
    router: {
      get: () => search,
      set: (next: Record<string, string | undefined>) => {
        search = Object.fromEntries(Object.entries(next).filter(([, value]) => value !== undefined))
        listeners.forEach((listener) => listener())
      },
      subscribe: (listener: () => void) => {
        listeners.add(listener)
        return () => listeners.delete(listener)
      },
    },
    state: { sedes: [] as Array<{ headquarter: Headquarter; buildingId: string }>, webgl: true },
  }
})

vi.mock('@tanstack/react-router', async () => {
  const { useSyncExternalStore } = await vi.importActual<typeof import('react')>('react')
  return {
    Link: ({ children, to }: { children: ReactNode; to: string }) => <a href={to}>{children}</a>,
    useNavigate: () => (options: { search: (prev: Record<string, string | undefined>) => Record<string, string | undefined> }) =>
      router.set(options.search(router.get())),
    useSearch: () => useSyncExternalStore(router.subscribe, router.get),
    useRouterState: () => ({ location: { pathname: '/energia/dashboard/edificio-3d' } }),
  }
})

vi.mock('@/features/dashboard/components/shell', () => ({
  DashboardShell: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}))
vi.mock('@/features/dashboard/components/modules-menu', () => ({ ModulesMenu: () => <button type="button">Módulos</button> }))
vi.mock('@/features/dashboard/api/billing-cycles', () => ({ fetchBillingCycles: () => Promise.resolve({ results: [] }) }))
vi.mock('../hooks/use-building-sedes', () => ({
  useBuildingSedes: () => ({ sedes: state.sedes, headquarters: state.sedes.map((sede) => sede.headquarter), isLoading: false }),
}))
vi.mock('@/features/dashboard/hooks/use-network-map', () => ({ useNetworkMap: () => ({ model: SANNA_MODEL }) }))
vi.mock('@/features/dashboard/hooks/use-network-insights', () => ({
  useNetworkPower: () => ({ analysis: null, granularity: 'hour', isLoading: false, isError: false }),
  useNetworkUnbalance: () => ({ ranks: [], isLoading: false, isError: false }),
  useNetworkEnergyCost: () => ({ sede: [], isLoading: false, isError: false }),
  useNetworkDevices: () => new Map(),
}))
vi.mock('../lib/webgl', () => ({ supportsWebGL: () => state.webgl }))

// El 3D no corre en jsdom: en su lugar, un botón por tablero y uno por piso con lo que recibe.
vi.mock('../components/building-3d-stage', () => ({
  Building3dStage: (props: Building3dViewProps) => (
    <div data-testid="stage" data-mode={props.mode} data-isolated={props.isolatedFloorId ?? ''} data-selected={props.selectedKey ?? ''}>
      {props.scene.panels.map((panel) => (
        <button key={panel.key} type="button" onClick={() => props.onSelectPanel(panel.key)}>
          3D {panel.name}
        </button>
      ))}
      <button type="button" onClick={() => props.onSelectFloor(props.scene.floors[0].id)}>
        3D losa
      </button>
    </div>
  ),
}))

const SANNA: Headquarter = { id: 7, name: 'Clínica Sanna San Borja', is_active: true, electrical_panels: [] }

async function renderPage(search: Record<string, string> = {}) {
  router.set(search)
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={client}>
      <Building3dPage />
    </QueryClientProvider>
  )
}

describe('Building3dPage', () => {
  beforeEach(() => {
    state.sedes = [{ headquarter: SANNA, buildingId: 'sanna-san-borja' }]
    state.webgl = true
  })

  it('sin sedes con edificio, lo dice y lleva al Mapa de Red', async () => {
    state.sedes = []
    await renderPage()
    expect(screen.getByText('Ninguna de tus sedes tiene sus planos cargados para verla en 3D todavía.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Ir al Mapa de Red →' })).toHaveAttribute('href', '/energia/dashboard/mapa')
  })

  it('muestra el edificio con sus pisos, los tableros que no tienen piso y el enlace al Mapa de Red', async () => {
    await renderPage()
    expect(await screen.findByTestId('stage')).toBeInTheDocument()
    expect(screen.getByText('6 tableros en 2 pisos · 1 sin piso')).toBeInTheDocument()

    const rail = screen.getByRole('navigation', { name: 'Pisos del edificio' })
    expect(within(rail).getByRole('button', { name: 'Todo el edificio' })).toHaveAttribute('aria-pressed', 'true')
    expect(within(rail).getByRole('button', { name: /Semisótano/ })).toBeInTheDocument()

    expect(screen.getByRole('button', { name: /Sin piso en los planos/ })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Ver en el Mapa de Red/ })).toHaveAttribute('href', '/energia/dashboard/mapa')
  })

  it('un clic en un tablero abre su detalle con su ubicación y quién lo alimenta', async () => {
    const user = userEvent.setup()
    await renderPage()
    await user.click(await screen.findByRole('button', { name: '3D TES-01' }))

    expect(router.get()).toMatchObject({ tablero: '12' })
    const detail = await screen.findByRole('complementary', { name: 'Detalle de TES-01' })
    expect(within(detail).getByText('Ubicación')).toBeInTheDocument()
    expect(within(detail).getByText('Piso 1')).toBeInTheDocument()
    expect(within(detail).getByText('Tablero TG-E2 · Semisótano')).toBeInTheDocument()
    expect(within(detail).getByText('TES-02')).toBeInTheDocument()
    expect(screen.getByTestId('stage')).toHaveAttribute('data-selected', 'TES01')
  })

  it('un clic en la losa abre el resumen de la sede', async () => {
    const user = userEvent.setup()
    await renderPage()
    await user.click(await screen.findByRole('button', { name: '3D losa' }))
    expect(router.get()).toMatchObject({ info: 'sede' })
    expect(await screen.findByRole('complementary', { name: 'Detalle de Clínica Sanna San Borja' })).toBeInTheDocument()
  })

  it('elegir un piso lo aísla (va en la URL) y «Todo el edificio» lo suelta', async () => {
    const user = userEvent.setup()
    await renderPage()
    const rail = await screen.findByRole('navigation', { name: 'Pisos del edificio' })
    await user.click(within(rail).getByRole('button', { name: /Semisótano/ }))
    expect(router.get()).toMatchObject({ piso: 'semisotano' })
    expect(screen.getByTestId('stage')).toHaveAttribute('data-isolated', 'semisotano')

    await user.click(within(rail).getByRole('button', { name: 'Todo el edificio' }))
    expect(router.get().piso).toBeUndefined()
  })

  it('el buscador elige un tablero; si está en otro piso que el aislado, aísla el suyo', async () => {
    const user = userEvent.setup()
    await renderPage({ piso: 'semisotano' })
    await user.click(await screen.findByRole('combobox', { name: 'Buscar un tablero' }))
    await user.keyboard('tes-02')
    await user.click(screen.getByRole('option', { name: /TES-02/ }))
    expect(router.get()).toMatchObject({ tablero: '13', piso: 'piso-1' })
  })

  it('el recorrido camina por el piso de lo elegido', async () => {
    const user = userEvent.setup()
    await renderPage({ tablero: '14' })
    await user.click(await screen.findByRole('button', { name: 'Recorrido' }))
    expect(router.get()).toMatchObject({ modo: 'recorrido', piso: 'semisotano' })
    const stage = screen.getByTestId('stage')
    expect(stage).toHaveAttribute('data-mode', 'recorrido')
    expect(stage).toHaveAttribute('data-isolated', 'semisotano')
    // En el recorrido siempre se está en un piso.
    expect(screen.queryByRole('button', { name: 'Todo el edificio' })).not.toBeInTheDocument()
  })

  it('sin WebGL muestra el edificio en 2D (el gemelo del Mapa de Red) y no ofrece el recorrido', async () => {
    state.webgl = false
    await renderPage()
    expect(await screen.findByText(/Tu navegador no puede mostrar el 3D/)).toBeInTheDocument()
    expect(screen.queryByTestId('stage')).not.toBeInTheDocument()
    expect(screen.getByRole('group', { name: /por pisos/ })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Recorrido' })).not.toBeInTheDocument()
  })
})
