import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { loadBuildingLayout } from '../data/buildings'
import { indexBuilding } from '../lib/building-layout'
import { buildLayerView, type LayerInputs } from '../lib/network-layers'
import {
  EMPTY_NETWORK_MODEL,
  pointKey,
  type NetworkMapModel,
  type NetworkPanelNode,
  type NetworkPointNode,
  type NetworkSelection,
} from '../lib/network-map'
import { BuildingLocationInsight, NetworkBuildingView } from './network-building'

const TOTAL_KWH = 562

function point(panelId: number, id: number, name: string, kwh: number, panelKwh: number): NetworkPointNode {
  return {
    key: pointKey(panelId, id),
    id,
    panelId,
    panelName: `Tablero ${panelId}`,
    name,
    deviceName: 'Analizador de red Trifásico',
    kwh,
    shareOfPanel: (kwh / panelKwh) * 100,
    shareOfSede: (kwh / TOTAL_KWH) * 100,
    isActive: true,
    isOtherLoads: false,
    isPeak: false,
    description: null,
    channel: null,
    capacity: null,
    hardware: null,
    photoUrl: null,
    locationText: null,
    installationDate: null,
  }
}

function panel(id: number, name: string, kwh: number, points: NetworkPointNode[] = []): NetworkPanelNode {
  return {
    key: `panel-${id}`,
    id,
    name,
    typeLabel: '',
    isSinglePhase: false,
    status: 'ready',
    kwh,
    shareOfSede: (kwh / TOTAL_KWH) * 100,
    isPeak: false,
    mainMeterName: null,
    mainMeterId: null,
    points,
  }
}

// Plataforma de prueba: los tableros activos de la sede, con su nombre en la plataforma (562 kWh en total).
// TGN-2°PISO (semisótano) alimenta a 4 tableros del piso 2 y TGA-N (semisótano) al TD-D; TG-RT (piso 1)
// no alimenta a nadie; el de TFC-BAF no figura en los planos.
const TGN = panel(2, 'TGN-2°PISO', 312)
const TGRT = panel(3, 'Tablero General TG-RT', 120)
const TGA = panel(4, 'Tablero TGA (N)', 90, [point(4, 41, 'Data center UPS / Transformadores', 30, 90), point(4, 42, 'Hemodialisis', 20, 90)])
const BAF = panel(5, 'Tablero Fuerza y Control Bomba agua Fria (TFC-BAF)', 40, [point(5, 51, 'Bomba agua fría 1', 25, 40)])
const MODEL: NetworkMapModel = { ...EMPTY_NETWORK_MODEL, panels: [TGN, TGRT, TGA, BAF], totalKwh: TOTAL_KWH, isComplete: true }

const INPUTS: LayerInputs = {
  power: { analysis: null, isLoading: false, isError: false },
  unbalance: { ranks: [], isLoading: false, isError: false },
  cost: { sede: [], isLoading: false, isError: false },
  devicesById: new Map(),
  singleDay: true,
}
const VIEW = buildLayerView('consumo', MODEL, INPUTS)

/** Como el mapa: lo elegido queda elegido (en la página vive en la URL). */
async function renderView(initial: NetworkSelection = { kind: 'none' }) {
  const index = indexBuilding(await loadBuildingLayout('sanna-san-borja'), MODEL)
  const onSelect = vi.fn()
  function Harness() {
    const [selection, setSelection] = useState<NetworkSelection>(initial)
    return (
      <NetworkBuildingView
        index={index}
        networkPanels={MODEL.panels}
        view={VIEW}
        energyCost={[]}
        selection={selection}
        compareMode={false}
        compareColors={new Map()}
        canAddCompare
        periodLabel="Hoy · 9 de noviembre"
        periodShortLabel="Hoy"
        onSelect={(next) => {
          onSelect(next)
          setSelection(next)
        }}
        onToggleCompare={vi.fn()}
      />
    )
  }
  const view = render(<Harness />)
  return { ...view, index, onSelect }
}

const twin = () => screen.getByRole('group', { name: /por pisos: 8 tableros activos/ })
const storey = (name: RegExp) => within(twin()).getByRole('button', { name })
const detail = (floor: string) => screen.getByRole('region', { name: `Tableros activos de ${floor}` })
/** La red del piso: el piso arriba y sus tableros uno al lado del otro, con sus puntos debajo. */
const floorNetwork = (floor: string) => screen.getByRole('group', { name: `${floor}: sus tableros y puntos de monitoreo` })

describe('NetworkBuildingView', () => {
  it('muestra el edificio por pisos con sus tableros activos, sin planos', async () => {
    const { container } = await renderView()

    expect(screen.getByText('4 tableros con medidor y 5 sin medidor que dependen de ellos, en 3 pisos. 1 no se pudo ubicar en el edificio.')).toBeInTheDocument()
    // Cada piso dice cuánto consume y cuántos tableros activos tiene
    expect(storey(/^Semisótano: 402 kWh · 71\.5%, 3 tableros activos$/)).toBeInTheDocument()
    expect(storey(/^Piso 1: 120 kWh · 21\.4%, 1 tablero activo$/)).toBeInTheDocument()
    // Los del piso 2 no tienen medidor: su energía la mide TGN-2°PISO
    expect(storey(/^Piso 2: 4 sin medidor, 4 tableros activos$/)).toBeInTheDocument()
    expect(storey(/^Piso 5: sin tableros activos$/)).toBeInTheDocument()
    // Solo pisos de verdad: lo que no se pudo ubicar va en una lista aparte, no en el edificio
    expect(within(twin()).getAllByRole('button')).toHaveLength(9)

    expect(container.querySelector('svg[aria-label^="Plano de"]')).toBeNull()
    expect(screen.queryByText(/plano de distribución/)).not.toBeInTheDocument()
  })

  it('el piso abierto trae sus tableros uno al lado del otro, cada uno con sus puntos debajo: no hay una red aparte', async () => {
    await renderView()

    // Sin nada elegido se abre el piso con más tableros con medidor
    expect(storey(/^Semisótano:/)).toHaveAttribute('aria-pressed', 'true')
    const network = within(detail('Semisótano')).getByRole('group', { name: 'Semisótano: sus tableros y puntos de monitoreo' })

    // Arriba, el piso (como la sede en la red)
    expect(within(network).getByRole('button', { name: 'Piso Semisótano: 402 kWh, 71.5% de la sede. Ver el resumen de la sede' })).toBeInTheDocument()
    // Una columna por tablero con medidor: TGA-N y TGN-2°PISO, en ese orden
    const tga = within(network).getByRole('button', { name: /^Tablero Tablero TGA \(N\): 90 kWh, 16\.0% de la sede/ })
    const tgn = within(network).getByRole('button', { name: /^Tablero TGN-2°PISO: 312 kWh, 55\.5% de la sede/ })
    expect(tga.compareDocumentPosition(tgn) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    // Debajo de TGA-N, sus puntos y el TD-D, que cuelga de él sin medidor propio
    expect(within(network).getByRole('button', { name: /^Punto Data center UPS \/ Transformadores: 30 kWh, 33\.3% del tablero/ })).toBeInTheDocument()
    expect(within(network).getByRole('button', { name: /^Punto Hemodialisis: 20 kWh/ })).toBeInTheDocument()
    expect(within(network).getByText('TD-D · tablero sin medidor')).toBeInTheDocument()
    expect(within(network).getByText('Sin puntos de medición')).toBeInTheDocument()

    // TG-E1 alimenta a TGN-2°PISO, pero no tiene medidor: no aparece
    expect(within(detail('Semisótano')).queryByText(/TG-E1/)).not.toBeInTheDocument()
    // Una sola vista: la red del tablero no va aparte
    expect(screen.queryByRole('region', { name: /^Red de/ })).not.toBeInTheDocument()
  })

  it('un clic en un punto abre su detalle sin cambiar de piso; en el piso, el resumen de la sede', async () => {
    const user = userEvent.setup()
    const { onSelect } = await renderView()

    await user.click(within(floorNetwork('Semisótano')).getByRole('button', { name: /^Punto Data center UPS/ }))
    expect(onSelect).toHaveBeenLastCalledWith({ kind: 'point', panelId: TGA.id, pointKey: pointKey(TGA.id, 41) })
    expect(within(floorNetwork('Semisótano')).getByRole('button', { name: /^Punto Data center UPS/ })).toHaveAttribute('aria-pressed', 'true')

    await user.click(within(floorNetwork('Semisótano')).getByRole('button', { name: /^Tablero TGN-2°PISO:/ }))
    expect(onSelect).toHaveBeenLastCalledWith({ kind: 'panel', panelId: TGN.id })
    expect(detail('Semisótano')).toBeInTheDocument()

    await user.click(within(floorNetwork('Semisótano')).getByRole('button', { name: /^Piso Semisótano:/ }))
    expect(onSelect).toHaveBeenLastCalledWith({ kind: 'sede' })
    expect(detail('Semisótano')).toBeInTheDocument()
  })

  it('un piso sin tableros con medidor lista los suyos y desde dónde se miden', async () => {
    const user = userEvent.setup()
    const { onSelect } = await renderView()

    await user.click(storey(/^Piso 2:/))
    const piso2 = detail('Piso 2')
    expect(within(piso2).queryByRole('group')).not.toBeInTheDocument()
    expect(within(piso2).getAllByText('lo mide TGN-2°PISO · Semisótano')).toHaveLength(4)
    await user.click(within(piso2).getByRole('button', { name: 'TE-P2.1, sin medidor, lo mide TGN-2°PISO' }))
    expect(onSelect).toHaveBeenLastCalledWith({ kind: 'panel', panelId: TGN.id })
    // Se queda en el piso 2
    expect(detail('Piso 2')).toBeInTheDocument()
  })

  it('las conexiones con otros pisos llevan a ese piso', async () => {
    const user = userEvent.setup()
    await renderView()

    await user.click(within(detail('Semisótano')).getByRole('button', { name: /TGN-2°PISO alimenta a 4 tableros · Piso 2/ }))
    const piso2 = detail('Piso 2')
    expect(within(piso2).getByRole('button', { name: /^TE-P2\.1, sin medidor, lo mide TGN-2°PISO/ })).toBeInTheDocument()
    expect(within(piso2).getByRole('button', { name: /4 tableros reciben energía de TGN-2°PISO · Semisótano/ })).toBeInTheDocument()
    expect(storey(/^Piso 2:/)).toHaveAttribute('aria-pressed', 'true')
  })

  it('el piso abierto se abre en el gemelo: los de arriba suben; al pasar por otro, ese', async () => {
    const user = userEvent.setup()
    await renderView()
    const transformOf = (name: RegExp) => (storey(name) as unknown as SVGGElement).style.transform

    // Abierto el semisótano (el de entrada): suben los de arriba
    expect(transformOf(/^Piso 1:/)).toContain('translateY')
    expect(transformOf(/^Semisótano:/)).toBe('')

    await user.hover(storey(/^Piso 1:/))
    expect(screen.getByText('Piso 1 · 120 kWh · 21.4%')).toBeInTheDocument()
    expect(transformOf(/^Piso 2:/)).toContain('translateY')
    expect(transformOf(/^Piso 1:/)).toBe('')

    await user.unhover(storey(/^Piso 1:/))
    expect(transformOf(/^Piso 1:/)).toContain('translateY')
    expect(screen.getByText('Semisótano · 402 kWh · 71.5%')).toBeInTheDocument()
  })

  it('con un tablero elegido abre su piso; al ver el resumen de la sede el piso no cambia', async () => {
    const user = userEvent.setup()
    const { onSelect } = await renderView({ kind: 'panel', panelId: TGRT.id })

    expect(storey(/^Piso 1:/)).toHaveAttribute('aria-pressed', 'true')
    expect(within(detail('Piso 1')).getByRole('button', { name: /^Tablero Tablero General TG-RT:/ })).toHaveAttribute('aria-pressed', 'true')
    // Está en el edificio: no hay explicación de por qué no
    expect(screen.queryByText('No está en el edificio')).not.toBeInTheDocument()

    // El resumen de la sede (en la red era la tarjeta de arriba) no se lleva el piso abierto
    await user.click(screen.getByRole('button', { name: 'Resumen de la sede' }))
    expect(onSelect).toHaveBeenLastCalledWith({ kind: 'sede' })
    expect(screen.getByRole('button', { name: 'Resumen de la sede' })).toHaveAttribute('aria-pressed', 'true')
    expect(detail('Piso 1')).toBeInTheDocument()
  })

  it('dice qué tablero no está en el edificio y por qué; al elegirlo muestra sus puntos y el motivo', async () => {
    const user = userEvent.setup()
    const { onSelect } = await renderView()

    const list = screen.getByRole('region', { name: 'No están en el edificio' })
    expect(within(list).getByText('No están en el edificio (1)')).toBeInTheDocument()
    expect(within(list).getByText('No figura en los planos del edificio: buscamos «TFC-BAF» y no está.')).toBeInTheDocument()

    const baf = within(list).getByRole('button', { name: /^Tablero Fuerza y Control Bomba agua Fria \(TFC-BAF\)/ })
    expect(baf).toHaveTextContent('40 kWh · 7.1%')
    await user.click(baf)
    expect(onSelect).toHaveBeenLastCalledWith({ kind: 'panel', panelId: BAF.id })
    expect(baf).toHaveAttribute('aria-pressed', 'true')

    // No se abre ningún piso: en su lugar, por qué no está y sus puntos
    const card = screen.getByRole('region', { name: 'Tablero Fuerza y Control Bomba agua Fria (TFC-BAF) no está en el edificio' })
    expect(card).toHaveTextContent('40 kWh · 7.1%')
    expect(card).toHaveTextContent('buscamos «TFC-BAF» y no está')
    expect(card).toHaveTextContent('su nombre en la plataforma tiene que llevar el código que tiene en los planos')
    expect(within(card).getByRole('button', { name: /^Punto Bomba agua fría 1:/ })).toBeInTheDocument()
    expect(within(twin()).queryByRole('button', { pressed: true })).not.toBeInTheDocument()
    expect(screen.queryByRole('region', { name: /^Tableros activos de/ })).not.toBeInTheDocument()

    // Tocar un piso igual lo abre
    await user.click(storey(/^Piso 1:/))
    expect(detail('Piso 1')).toBeInTheDocument()
  })
})

describe('NetworkBuildingView en Oechsle Salaverry', () => {
  it('abre el sótano 1 con sus cuatro tableros generales, uno al lado del otro, y dice quién alimenta a quién', async () => {
    const panels = [
      panel(4, 'TG-TR1', 300),
      panel(39, 'TG-TR2 (TF-AA) - HVAC', 200),
      panel(34, 'TTA-TR1', 50),
      panel(35, 'Tableros TGE-TR1', 12),
    ]
    const model: NetworkMapModel = { ...EMPTY_NETWORK_MODEL, panels, totalKwh: TOTAL_KWH, isComplete: true }
    const index = indexBuilding(await loadBuildingLayout('oechsle-salaverry'), model)
    render(
      <NetworkBuildingView
        index={index}
        networkPanels={panels}
        view={buildLayerView('consumo', model, INPUTS)}
        energyCost={[]}
        selection={{ kind: 'none' }}
        compareMode={false}
        compareColors={new Map()}
        canAddCompare
        periodShortLabel="Hoy"
        onSelect={vi.fn()}
        onToggleCompare={vi.fn()}
      />
    )

    const network = within(detail('Sótano 1')).getByRole('group', { name: 'Sótano 1: sus tableros y puntos de monitoreo' })
    expect(within(network).getAllByRole('button', { name: /^Tablero / })).toHaveLength(4)
    expect(within(network).getByText('Alimenta a TTA-TR1')).toBeInTheDocument()
    expect(within(network).getByText('Alimenta a Tableros TGE-TR1')).toBeInTheDocument()
    expect(within(network).getByText('TACI · tablero sin medidor')).toBeInTheDocument()
    // El gemelo tiene los dos sótanos, abajo del terreno
    expect(screen.getByRole('button', { name: /^Sótano 2: / })).toBeInTheDocument()
  })
})

describe('BuildingLocationInsight', () => {
  it('dice el piso y a quién alimenta, sin nombrar al que lo alimenta si no está activo', async () => {
    const { index } = await renderView()
    const { container } = render(<BuildingLocationInsight index={index} panel={TGN} />)
    const section = within(container)

    expect(section.getByText('Semisótano')).toBeInTheDocument()
    // TG-E1 lo alimenta según los unifilares, pero no tiene medidor ni cuelga de uno medido
    expect(section.queryByText('Lo alimenta')).not.toBeInTheDocument()
    expect(section.getByText('TE-P2.1, TE-P2.2, TN-P2.1 y 1 más')).toBeInTheDocument()
  })
})
