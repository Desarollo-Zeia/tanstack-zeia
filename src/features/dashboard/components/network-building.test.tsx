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

// Plataforma de prueba: los tableros con medidor de la sede, con su nombre en la plataforma (562 kWh en total).
// TGN-2°PISO (semisótano) alimenta a 4 tableros sin medidor del piso 2 y TGA-N (semisótano) al TD-D, sin
// medidor; TG-RT (piso 1) no alimenta a nadie; el de TFC-BAF no figura en los planos.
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

const twin = () => screen.getByRole('group', { name: /por pisos: 3 tableros con medidor/ })
const storey = (name: RegExp) => within(twin()).getByRole('button', { name })
const detail = (floor: string) => screen.getByRole('region', { name: `Tableros con medidor de ${floor}` })
/** La red del piso: el piso arriba y sus tableros uno al lado del otro, con sus puntos debajo. */
const floorNetwork = (floor: string) => screen.getByRole('group', { name: `${floor}: sus tableros y puntos de monitoreo` })

describe('NetworkBuildingView', () => {
  it('muestra el edificio por pisos con sus tableros con medidor, sin planos', async () => {
    const { container } = await renderView()

    expect(screen.getByText('4 tableros con medidor, en 2 pisos y 1 sin piso en los planos.')).toBeInTheDocument()
    // El resumen de la sede se abre desde la tarjeta del piso: no hay un botón aparte
    expect(screen.queryByRole('button', { name: 'Resumen de la sede' })).not.toBeInTheDocument()
    // Cada piso dice cuánto consume y cuántos tableros con medidor tiene
    expect(storey(/^Semisótano: 402 kWh · 71\.5%, 2 tableros con medidor$/)).toBeInTheDocument()
    expect(storey(/^Piso 1: 120 kWh · 21\.4%, 1 tablero con medidor$/)).toBeInTheDocument()
    // Los del piso 2 no tienen medidor: no se dibujan
    expect(storey(/^Piso 2: sin medidores$/)).toBeInTheDocument()
    expect(storey(/^Piso 5: sin medidores$/)).toBeInTheDocument()
    // Solo pisos de verdad
    expect(within(twin()).getAllByRole('button')).toHaveLength(9)
    // Sin listas de tableros sin medidor ni de conexiones según el unifilar
    expect(screen.queryByText(/No están en el edificio/)).not.toBeInTheDocument()
    expect(screen.queryByText(/Con otros pisos/)).not.toBeInTheDocument()
    expect(screen.queryByText(/Sin medidor: depende de uno medido/)).not.toBeInTheDocument()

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
    // Debajo de TGA-N, sus puntos; el TD-D, que cuelga de él sin medidor propio, no se nombra
    expect(within(network).getByRole('button', { name: /^Punto Data center UPS \/ Transformadores: 30 kWh, 33\.3% del tablero/ })).toBeInTheDocument()
    expect(within(network).getByRole('button', { name: /^Punto Hemodialisis: 20 kWh/ })).toBeInTheDocument()
    expect(within(network).queryByText(/TD-D/)).not.toBeInTheDocument()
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

  it('un piso sin tableros con medidor lo dice, sin listar los que no tienen', async () => {
    const user = userEvent.setup()
    await renderView()

    await user.click(storey(/^Piso 2:/))
    const piso2 = detail('Piso 2')
    expect(within(piso2).getByText('Este piso no tiene tableros con medidor.')).toBeInTheDocument()
    expect(within(piso2).queryByRole('group')).not.toBeInTheDocument()
    expect(within(piso2).queryByText(/TE-P2\.1/)).not.toBeInTheDocument()
    expect(within(piso2).queryByText(/lo mide/)).not.toBeInTheDocument()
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
    // Tiene piso: no se abren los tableros sin piso
    expect(screen.queryByRole('region', { name: 'Tableros con medidor sin piso en los planos' })).not.toBeInTheDocument()

    // El resumen de la sede (con un clic en la tarjeta del piso) no se lleva el piso abierto
    await user.click(within(floorNetwork('Piso 1')).getByRole('button', { name: /^Piso Piso 1:/ }))
    expect(onSelect).toHaveBeenLastCalledWith({ kind: 'sede' })
    expect(detail('Piso 1')).toBeInTheDocument()
  })

  it('los tableros con medidor sin piso van arriba del edificio, con lo que suman en el total, y se abren como un piso', async () => {
    const user = userEvent.setup()
    const { onSelect } = await renderView()

    // A la vista, arriba del edificio (no debajo)
    const strip = screen.getByRole('button', {
      name: 'Sin piso en los planos: 1 tablero con medidor, 40 kWh, 7.1% del total de la sede',
    })
    expect(strip).toHaveTextContent('Tablero Fuerza y Control Bomba agua Fria (TFC-BAF)')
    expect(strip).toHaveTextContent('7.1% de la sede')
    expect(strip.compareDocumentPosition(twin()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(strip).toHaveAttribute('aria-pressed', 'false')

    // Un clic lo abre a la derecha como un piso: lo que suman arriba y sus tableros con sus puntos
    await user.click(strip)
    expect(strip).toHaveAttribute('aria-pressed', 'true')
    const unplaced = screen.getByRole('region', { name: 'Tableros con medidor sin piso en los planos' })
    const network = within(unplaced).getByRole('group', { name: 'Tableros con medidor: sus tableros y puntos de monitoreo' })
    expect(
      within(network).getByRole('button', { name: /^Sin piso en los planos Tableros con medidor: 40 kWh, 7\.1% de la sede/ })
    ).toBeInTheDocument()
    expect(within(network).getByRole('button', { name: /^Tablero Tablero Fuerza y Control Bomba agua Fria \(TFC-BAF\):/ })).toBeInTheDocument()
    expect(within(network).getByRole('button', { name: /^Punto Bomba agua fría 1:/ })).toBeInTheDocument()
    // Debajo, por qué no tiene piso y qué falta
    expect(unplaced).toHaveTextContent('Tienen medidor y su consumo suma en el total de la sede')
    expect(unplaced).toHaveTextContent('buscamos «TFC-BAF» y no está')
    // En el edificio no queda ningún piso abierto
    expect(within(twin()).queryByRole('button', { pressed: true })).not.toBeInTheDocument()

    await user.click(within(network).getByRole('button', { name: /^Punto Bomba agua fría 1:/ }))
    expect(onSelect).toHaveBeenLastCalledWith({ kind: 'point', panelId: BAF.id, pointKey: pointKey(BAF.id, 51) })
    expect(screen.getByRole('region', { name: 'Tableros con medidor sin piso en los planos' })).toBeInTheDocument()

    // Tocar un piso igual lo abre
    await user.click(storey(/^Piso 1:/))
    expect(detail('Piso 1')).toBeInTheDocument()
  })

  it('con uno de ellos elegido (desde el detalle o la URL) se abre directo', async () => {
    await renderView({ kind: 'panel', panelId: BAF.id })
    expect(screen.getByRole('region', { name: 'Tableros con medidor sin piso en los planos' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^Sin piso en los planos:/ })).toHaveAttribute('aria-pressed', 'true')
  })
})

describe('NetworkBuildingView en Oechsle Salaverry', () => {
  it('abre el sótano 1 con sus cuatro tableros generales, uno al lado del otro, y dice cuál alimenta a cuál', async () => {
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
    // Entre tableros con medidor del mismo piso
    expect(within(network).getByText('Alimenta a TTA-TR1')).toBeInTheDocument()
    expect(within(network).getByText('Alimenta a Tableros TGE-TR1')).toBeInTheDocument()
    // Los sin medidor (TACI, TF-BA, TF-BS…) no se nombran
    expect(within(network).queryByText(/TACI/)).not.toBeInTheDocument()
    expect(screen.getByText('4 tableros con medidor, en 1 piso.')).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Con medidor, sin piso en los planos' })).not.toBeInTheDocument()
    expect(screen.queryByText(/Con otros pisos/)).not.toBeInTheDocument()
    // El gemelo tiene los dos sótanos, abajo del terreno
    expect(screen.getByRole('button', { name: /^Sótano 2: sin medidores$/ })).toBeInTheDocument()
  })
})

describe('BuildingLocationInsight', () => {
  it('dice el piso; sin tableros con medidor que lo alimenten o que alimente, no nombra ninguno', async () => {
    const { index } = await renderView()
    const { container } = render(<BuildingLocationInsight index={index} panel={TGN} />)
    const section = within(container)

    expect(section.getByText('Semisótano')).toBeInTheDocument()
    // TG-E1 lo alimenta según los unifilares, pero no tiene medidor; los que alimenta tampoco
    expect(section.queryByText('Lo alimenta')).not.toBeInTheDocument()
    expect(section.queryByText('Alimenta a')).not.toBeInTheDocument()
  })

  it('nombra solo tableros con medidor: TTA-TR1 recibe de TG-TR1 y alimenta a TGE-TR1', async () => {
    const panels = [panel(4, 'TG-TR1', 300), panel(39, 'TG-TR2 (TF-AA) - HVAC', 200), panel(34, 'TTA-TR1', 50), panel(35, 'Tableros TGE-TR1', 12)]
    const model: NetworkMapModel = { ...EMPTY_NETWORK_MODEL, panels, totalKwh: TOTAL_KWH, isComplete: true }
    const index = indexBuilding(await loadBuildingLayout('oechsle-salaverry'), model)

    const tta = within(render(<BuildingLocationInsight index={index} panel={panels[2]} />).container)
    expect(tta.getByText('Sótano 1')).toBeInTheDocument()
    expect(tta.getByText('TG-TR1 · Sótano 1')).toBeInTheDocument()
    expect(tta.getByText('TGE-TR1')).toBeInTheDocument()

    // TG-TR1 alimenta a 12 tableros según los unifilares; con medidor, solo a TTA-TR1
    const tgtr1 = within(render(<BuildingLocationInsight index={index} panel={panels[0]} />).container)
    expect(tgtr1.getByText('TTA-TR1')).toBeInTheDocument()
  })
})
