import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { loadBuildingLayout } from '../data/buildings'
import { indexBuilding } from '../lib/building-layout'
import { EMPTY_NETWORK_MODEL, type NetworkMapModel, type NetworkPanelNode } from '../lib/network-map'
import { NetworkBuildingView } from './network-building'

// Plataforma de prueba: un solo tablero con medidor, el TGN-2°PISO del semisótano.
const PANEL: NetworkPanelNode = {
  key: 'panel-2',
  id: 2,
  name: 'TGN-2°PISO',
  typeLabel: '',
  isSinglePhase: false,
  status: 'ready',
  kwh: 312,
  shareOfSede: 100,
  isPeak: false,
  mainMeterName: null,
  mainMeterId: null,
  points: [],
}
const MODEL: NetworkMapModel = { ...EMPTY_NETWORK_MODEL, panels: [PANEL], totalKwh: 312, isComplete: true }

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>
}

async function renderView(locatedKey: string | null, focus = false, floorId: string | null = null) {
  const index = indexBuilding(await loadBuildingLayout('sanna-san-borja'), MODEL)
  const handlers = { onSelectPanel: vi.fn(), onLocate: vi.fn(), onOpenFloor: vi.fn() }
  const view = render(
    <NetworkBuildingView
      index={index}
      networkPanels={MODEL.panels}
      locatedKey={locatedKey}
      focusPanel={focus ? PANEL : null}
      focusDiagram={focus ? <div>Red del TGN</div> : null}
      floorId={floorId}
      {...handlers}
    />,
    { wrapper }
  )
  return { ...view, ...handlers }
}

describe('NetworkBuildingView', () => {
  it('la lista de pisos marca los tableros con medidor', async () => {
    const user = userEvent.setup()
    const { onSelectPanel } = await renderView(null)

    expect(screen.getByRole('region', { name: 'Corte del edificio por pisos' })).toBeInTheDocument()
    expect(screen.getByText('Con medidor (1):')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /TGN-2°PISO\s*·\s*Semisótano/ }))
    expect(onSelectPanel).toHaveBeenCalledWith(PANEL)

    // También desde el corte: el chip del tablero medido
    await user.click(screen.getByRole('button', { name: 'TGN-2°PISO' }))
    expect(onSelectPanel).toHaveBeenCalledTimes(2)
  })

  it('sin tablero ubicado ni piso abierto muestra el plano del piso del tablero con medidor, no un aviso', async () => {
    const { container } = await renderView(null)

    expect(screen.queryByText(/Elige un tablero con medidor/)).not.toBeInTheDocument()
    await waitFor(() => expect(container.querySelector('svg[aria-label^="Plano de Semisótano"] path')).not.toBeNull())
  })

  it('el nombre de un piso abre su plano', async () => {
    const user = userEvent.setup()
    const first = await renderView(null)

    await user.click(screen.getByRole('button', { name: /Piso 2/ }))
    expect(first.onOpenFloor).toHaveBeenCalledWith('piso-2')

    first.unmount()
    const { container } = await renderView(null, false, 'piso-2')
    expect(screen.getByRole('button', { name: /Piso 2/ })).toHaveAttribute('aria-pressed', 'true')
    await waitFor(() => expect(container.querySelector('svg[aria-label^="Plano de Piso 2"] path')).not.toBeNull())
  })

  it('un tablero sin medidor solo se ubica en su plano', async () => {
    const user = userEvent.setup()
    const { onLocate, onSelectPanel } = await renderView(null)

    await user.click(screen.getByRole('button', { name: 'TE-P2.3' }))
    expect(onLocate).toHaveBeenCalledWith('TE-P2.3')
    expect(onSelectPanel).not.toHaveBeenCalled()
  })

  it('el tablero ubicado sin medidor dice cómo le llega la energía y cuál la registra', async () => {
    const user = userEvent.setup()
    const { container, onSelectPanel } = await renderView('TEP22')

    expect(screen.getByRole('heading', { name: 'TE-P2.2' })).toBeInTheDocument()
    expect(screen.getByText(/No tiene medidor propio/)).toBeInTheDocument()
    // Cadena según los unifilares: TG-E1 → TGN-2°PISO → TE-P2.2
    expect(screen.getByRole('button', { name: /TG-E1\s*·\s*Semisótano/ })).toBeInTheDocument()
    await waitFor(() => expect(container.querySelector('svg[aria-label^="Plano de Piso 2"] path')).not.toBeNull())

    await user.click(screen.getByRole('button', { name: /Ver el plano y la red de TGN-2°PISO/ }))
    expect(onSelectPanel).toHaveBeenCalledWith(PANEL)
  })

  it('con un tablero elegido oculta la lista y deja su plano junto a su red', async () => {
    const user = userEvent.setup()
    const { container } = await renderView('TGN2P', true)

    expect(screen.queryByRole('region', { name: 'Corte del edificio por pisos' })).not.toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Red de TGN-2°PISO' })).toHaveTextContent('Red del TGN')
    await waitFor(() => expect(container.querySelector('svg[aria-label^="Plano de Semisótano"] path')).not.toBeNull())
    // Los puntos ya están al lado: no hay atajo a la red completa (queda «Red» en la barra del mapa)
    expect(screen.queryByRole('button', { name: 'Ver toda la red' })).not.toBeInTheDocument()

    // La lista vuelve a la izquierda del plano para elegir otro
    await user.click(screen.getByRole('button', { name: 'Elegir otro tablero' }))
    expect(screen.getByRole('region', { name: 'Corte del edificio por pisos' })).toBeInTheDocument()
  })
})
