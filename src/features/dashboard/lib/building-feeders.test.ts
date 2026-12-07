import { describe, expect, it } from 'vitest'
import { loadBuildingLayout } from '../data/buildings'
import { indexBuilding, normalizePanelCode, type BuildingLayout } from './building-layout'
import {
  NO_LEVEL_ROW,
  absenceText,
  activeDistribution,
  activeRoute,
  activeSubtree,
  buildingAbsences,
  defaultFloorId,
  floorIdOf,
  floorName,
  floorRootView,
  floorSummaries,
  floorValue,
} from './building-feeders'
import { EMPTY_NETWORK_MODEL, type NetworkMapModel, type NetworkPanelNode } from './network-map'

function panelNode(id: number, name: string, kwh = 10, status: NetworkPanelNode['status'] = 'ready'): NetworkPanelNode {
  return {
    key: `panel-${id}`,
    id,
    name,
    typeLabel: '',
    isSinglePhase: false,
    status,
    kwh,
    shareOfSede: 10,
    isPeak: false,
    mainMeterName: null,
    mainMeterId: null,
    points: [],
  }
}

function modelOf(panels: NetworkPanelNode[]): NetworkMapModel {
  return { ...EMPTY_NETWORK_MODEL, panels, isComplete: true }
}

// TG-E1 (semisótano) → TGN-2°PISO (semisótano) → TE-P2.1 y TE-P2.2 (piso 2); TE-P2.2 → T-X (piso 2).
// TG-E1 → TD-N1.1 (piso 1). TD-LAB (sin piso) → T-MICRO (piso 1). TG-P1 (semisótano) sin conexiones.
const LAYOUT: BuildingLayout = {
  id: 'demo',
  name: 'Demo',
  source: 'prueba',
  levels: [
    { id: 'piso-2', label: 'Piso 2', plan: 'piso-2' },
    { id: 'piso-1', label: 'Piso 1', plan: 'piso-1' },
    { id: 'semisotano', label: 'Semisótano', plan: 'semisotano' },
  ],
  plans: {},
  panels: [
    { code: 'TG-E1', level: 'semisotano' },
    { code: 'TGN-2°PISO', level: 'semisotano', parent: 'TG-E1' },
    { code: 'TE-P2.2', level: 'piso-2', parent: 'TGN-2°PISO' },
    { code: 'TE-P2.1', level: 'piso-2', parent: 'TGN-2°PISO' },
    { code: 'T-X', level: 'piso-2', parent: 'TE-P2.2' },
    { code: 'TD-N1.1', level: 'piso-1', parent: 'TG-E1' },
    { code: 'TD-LAB', level: null },
    { code: 'T-MICRO', level: 'piso-1', parent: 'TD-LAB' },
    { code: 'TG-P1', level: 'semisotano' },
  ],
}

const key = normalizePanelCode

describe('activeDistribution', () => {
  it('muestra los tableros con medidor y los que cuelgan de ellos; nada más', () => {
    const bombas = panelNode(3, 'Tablero Bombas')
    const panels = [panelNode(1, 'TGN-2°PISO'), panelNode(2, 'Tablero General TG-P1'), bombas]
    const distribution = activeDistribution(indexBuilding(LAYOUT, modelOf(panels)), panels)

    expect(distribution.roots).toEqual(['TGP1', 'TGN2P'])
    expect(distribution.keys).toEqual(['TGP1', 'TGN2P', 'TEP21', 'TEP22', 'TX'])
    // TG-E1 lo alimenta pero no tiene medidor: no se muestra. Tampoco TD-N1.1, TD-LAB ni T-MICRO.
    expect(distribution.keys).not.toContain('TGE1')
    // Los que no tienen medidor dicen cuál los mide (el más cercano hacia arriba)
    expect(Object.fromEntries(distribution.measuredBy)).toEqual({ TEP21: 'TGN2P', TEP22: 'TGN2P', TX: 'TGN2P' })
    expect(distribution.levelIds).toEqual(['piso-2', 'semisotano'])
    expect(distribution.hasUnknownLevel).toBe(false)
    // El de la plataforma que no está en los planos sigue disponible, sin piso
    expect(distribution.unplaced).toEqual([bombas])
  })

  it('un medido que cuelga de otro medido va dentro de su rama', () => {
    const panels = [panelNode(1, 'TG-E1'), panelNode(2, 'TGN-2°PISO')]
    const distribution = activeDistribution(indexBuilding(LAYOUT, modelOf(panels)), panels)

    expect(distribution.roots).toEqual(['TGE1'])
    expect(distribution.keys).toEqual(['TGE1', 'TDN11', 'TGN2P', 'TEP21', 'TEP22', 'TX'])
    expect(distribution.measuredBy.get('TDN11')).toBe('TGE1')
    expect(distribution.measuredBy.get('TEP21')).toBe('TGN2P')
  })

  it('el que no tiene medidor entre dos medidos se muestra: depende del de arriba', () => {
    const panels = [panelNode(1, 'TG-E1'), panelNode(2, 'TE-P2.2')]
    const index = indexBuilding(LAYOUT, modelOf(panels))
    const distribution = activeDistribution(index, panels)
    const included = new Set(distribution.keys)

    expect(included.has('TGN2P')).toBe(true)
    expect(distribution.measuredBy.get('TGN2P')).toBe('TGE1')
    expect(distribution.measuredBy.get('TX')).toBe('TEP22')
    expect(activeRoute(index, included, 'TX')).toEqual(['TGE1', 'TGN2P', 'TEP22', 'TX'])
    expect(activeSubtree(index, 'TGN2P')).toEqual(new Set(['TGN2P', 'TEP21', 'TEP22', 'TX']))
  })

  it('sin tableros medidos en los planos no muestra ninguno', () => {
    const panels = [panelNode(1, 'Tablero Bombas')]
    const distribution = activeDistribution(indexBuilding(LAYOUT, modelOf(panels)), panels)
    expect(distribution.keys).toEqual([])
    expect(distribution.unplaced).toEqual(panels)
  })
})

describe('floorSummaries', () => {
  const panels = [panelNode(1, 'TGN-2°PISO', 300), panelNode(2, 'Tablero General TG-P1', 100), panelNode(3, 'Tablero Bombas', 50)]
  const index = indexBuilding(LAYOUT, modelOf(panels))
  const distribution = activeDistribution(index, panels)
  const floors = floorSummaries(index, distribution)
  const floor = (id: string) => floors.find((f) => f.id === id)!

  it('un resumen por piso del edificio, de arriba hacia abajo', () => {
    expect(floors.map((f) => f.id)).toEqual(['piso-2', 'piso-1', 'semisotano'])
    expect(floor('semisotano').keys).toEqual(['TGP1', 'TGN2P'])
    expect(floor('piso-2').keys).toEqual(['TEP21', 'TEP22', 'TX'])
    expect(floor('piso-1').keys).toEqual([])
  })

  it('el consumo de un piso es el de sus tableros con medidor', () => {
    expect(floor('semisotano').kwh).toBe(400)
    expect(floor('piso-2').kwh).toBe(0)
    expect(floor('piso-2').measured).toEqual([])
  })

  it('dice de dónde le llega la energía: por el montante desde la acometida o desde otro piso', () => {
    // TG-P1 y TGN-2°PISO no cuelgan de otro mostrado: les llega por el montante
    expect(floor('semisotano').fedFromSede).toBe(true)
    expect(floor('semisotano').linkedFloors).toEqual(['piso-2'])
    // Los del piso 2 cuelgan de TGN-2°PISO, en el semisótano
    expect(floor('piso-2').fedFromSede).toBe(false)
    expect(floor('piso-2').linkedFloors).toEqual(['semisotano'])
  })

  it('solo los pisos de los planos: lo que no tiene piso no se suma a ninguno', () => {
    expect(floors.map((f) => f.id)).not.toContain(NO_LEVEL_ROW)
    expect(floors.flatMap((f) => f.measured).map((p) => p.name)).not.toContain('Tablero Bombas')
  })

  it('textos del piso y piso de cada tablero', () => {
    expect(floorName(floor('semisotano'))).toBe('Semisótano')
    expect(floorValue(floor('semisotano'), 450, true)).toBe('400 kWh · 88.9%')
    expect(floorValue(floor('semisotano'), 450)).toBe('400 kWh · 89%')
    expect(floorValue(floor('piso-2'), 450)).toBe('3 sin medidor')
    expect(floorValue(floor('piso-1'), 450)).toBe('sin tableros activos')
    expect(floorIdOf(index, 'TEP21')).toBe('piso-2')
    // Sin piso en los planos, o fuera de ellos: no hay piso que abrir
    expect(floorIdOf(index, 'TDLAB')).toBeNull()
    expect(floorIdOf(index, key('Tablero Bombas'))).toBeNull()
    expect(floorIdOf(index, null)).toBeNull()
  })

  it('sin nada elegido se abre el piso con más tableros con medidor; con empate, el de más arriba', () => {
    expect(defaultFloorId(floors)).toBe('semisotano')
    const tied = [panelNode(7, 'TE-P2.1'), panelNode(8, 'Tablero General TG-P1')]
    const tiedIndex = indexBuilding(LAYOUT, modelOf(tied))
    expect(defaultFloorId(floorSummaries(tiedIndex, activeDistribution(tiedIndex, tied)))).toBe('piso-2')
  })

  it('mientras carga no inventa consumo', () => {
    const loading = [panelNode(1, 'TGN-2°PISO', 0, 'loading')]
    const loadingIndex = indexBuilding(LAYOUT, modelOf(loading))
    const summary = floorSummaries(loadingIndex, activeDistribution(loadingIndex, loading)).find((f) => f.id === 'semisotano')!
    expect(summary.isLoading).toBe(true)
    expect(floorValue(summary, 0)).toBe('cargando…')
    expect(floorRootView(summary, 0, { layer: 'consumo', sede: { value: null, unit: 'kWh', caption: null, badge: null } }, []).value).toBeNull()
  })
})

describe('floorRootView', () => {
  const panels = [panelNode(1, 'TGN-2°PISO', 300), panelNode(2, 'Tablero General TG-P1', 100)]
  const index = indexBuilding(LAYOUT, modelOf(panels))
  const semisotano = floorSummaries(index, activeDistribution(index, panels)).find((f) => f.id === 'semisotano')!
  const sede = { value: null, unit: '', caption: 'Sin tarifa configurada', badge: null }

  it('arriba de sus tableros, el piso dice sus kWh y su parte de la sede', () => {
    expect(floorRootView(semisotano, 500, { layer: 'consumo', sede }, [])).toEqual({
      value: '400',
      unit: 'kWh',
      caption: '80.0% de la sede',
      badge: null,
    })
  })

  it('con la capa Costo, lo que le toca de los cargos de energía; sin tarifa, lo que dice la sede', () => {
    const soles = [{ currency: 'PEN', amount: 250, pricePerKwh: 0.5 }]
    expect(floorRootView(semisotano, 500, { layer: 'costo', sede }, soles)).toEqual({
      value: 'S/200',
      unit: 'energía',
      caption: '80.0% de la sede',
      badge: null,
    })
    expect(floorRootView(semisotano, 500, { layer: 'costo', sede }, [])).toEqual({
      value: null,
      unit: '',
      caption: 'Sin tarifa configurada',
      badge: null,
    })
  })
})

describe('buildingAbsences', () => {
  // Como LAYOUT, más TD-AUX: cuelga de TGN-2°PISO y los planos no dicen en qué piso está.
  const layout: BuildingLayout = { ...LAYOUT, panels: [...LAYOUT.panels, { code: 'TD-AUX', level: null, parent: 'TGN-2°PISO' }] }
  const tgn = panelNode(1, 'TGN-2°PISO')
  const tgp1 = panelNode(2, 'Tablero General TG-P1')
  const panels = [
    tgn,
    tgp1,
    panelNode(3, 'Tablero Bombas'),
    panelNode(4, 'Tablero Fuerza y Control Bomba agua Fria (TFC-BAF)'),
    panelNode(5, 'TG-P1'),
    panelNode(6, 'TD-LAB'),
  ]
  const index = indexBuilding(layout, modelOf(panels))
  const absences = buildingAbsences(index, activeDistribution(index, panels), panels)
  const absence = (name: string) => absences.find((a) => a.name === name)!

  it('lista los tableros activos que no están en el edificio: primero los de la plataforma, después los sin medidor', () => {
    expect(absences.map((a) => [a.name, a.reason])).toEqual([
      ['Tablero Bombas', 'not-in-plans'],
      ['Tablero Fuerza y Control Bomba agua Fria (TFC-BAF)', 'not-in-plans'],
      ['TG-P1', 'shared-code'],
      ['TD-LAB', 'no-floor'],
      ['TD-AUX', 'no-floor'],
    ])
    // Los que tienen su piso no están en la lista
    expect(absences.some((a) => a.panel === tgn || a.panel === tgp1)).toBe(false)
  })

  it('dice por qué no está, en una frase', () => {
    expect(absenceText(absence('Tablero Bombas'))).toBe('Su nombre no coincide con ningún tablero de los planos del edificio.')
    // Se busca el código que trae el nombre, como está escrito
    expect(absence('Tablero Fuerza y Control Bomba agua Fria (TFC-BAF)').searched).toEqual(['TFC-BAF'])
    expect(absenceText(absence('Tablero Fuerza y Control Bomba agua Fria (TFC-BAF)'))).toBe(
      'No figura en los planos del edificio: buscamos «TFC-BAF» y no está.'
    )
    expect(absence('TG-P1').sharedWith).toBe(tgp1)
    expect(absenceText(absence('TG-P1'))).toBe('Usa el mismo tablero de los planos (TG-P1) que Tablero General TG-P1, que es el que se muestra.')
    expect(absenceText(absence('TD-LAB'))).toBe('Está en los planos (TD-LAB), pero no dicen en qué piso.')
    // El que no tiene medidor dice cuál lo mide
    expect(absence('TD-AUX').panel).toBeNull()
    expect(absence('TD-AUX').measuredBy).toBe(tgn)
    expect(absenceText(absence('TD-AUX'))).toBe('No tiene medidor (lo mide TGN-2°PISO) y los planos no dicen en qué piso está.')
  })

  it('si todo tiene su piso, la lista está vacía', () => {
    const placed = [tgn, tgp1]
    const placedIndex = indexBuilding(LAYOUT, modelOf(placed))
    expect(buildingAbsences(placedIndex, activeDistribution(placedIndex, placed), placed)).toEqual([])
  })
})

describe('edificio de Oechsle Salaverry', () => {
  it('los tableros generales en el sótano 1 y, en cada piso, lo que cuelga de ellos', async () => {
    const layout = await loadBuildingLayout('oechsle-salaverry')
    // Los tableros de la sede en la plataforma, con sus nombres de ahí
    const panels = [
      panelNode(4, 'TG-TR1'),
      panelNode(39, 'TG-TR2 (TF-AA) - HVAC'),
      panelNode(34, 'TTA-TR1'),
      panelNode(35, 'Tableros TGE-TR1'),
    ]
    const index = indexBuilding(layout, modelOf(panels))
    const distribution = activeDistribution(index, panels)
    const floors = floorSummaries(index, distribution)
    const floor = (id: string) => floors.find((f) => f.id === id)!

    // Los cuatro con medidor están en el sótano 1; solo TG-TR1 y TG-TR2 vienen de un transformador
    expect(floor('sotano-1').measured.map((p) => p.id).sort((a, b) => a - b)).toEqual([4, 34, 35, 39])
    expect([...distribution.roots]).toEqual(['TGTR1', 'TGTR2'])
    // Cada tablero sin medidor dice cuál lo mide: el más cercano hacia arriba
    expect(distribution.measuredBy.get(key('TD-A1'))).toBe('TGTR1')
    expect(distribution.measuredBy.get(key('TDE-A1'))).toBe('TGETR1')
    expect(distribution.measuredBy.get(key('TD-ST1'))).toBe('TGETR1')
    expect(distribution.measuredBy.get(key('TD-F'))).toBe('TGTR2')
    expect(floor('piso-2').keys).toEqual(expect.arrayContaining([key('TD-A1'), key('TDE-A1'), key('TD-ST1'), key('TD-F')]))
    expect(floor('piso-6').keys).toEqual([key('TF-ASC1'), key('TF-ASC2')])
    expect(floor('azotea').keys).toEqual(expect.arrayContaining([key('TDF-CH'), key('TF-BAHP'), key('TF-BAHS')]))
    // Los del estacionamiento vienen del centro comercial y el grupo electrógeno no cuelga de ninguno medido
    expect(floor('piso-4').keys).toEqual([])
    expect(distribution.keys).not.toContain(key('TG-E'))

    // Lo que el unifilar no ubica en un piso se lista aparte, con quién lo mide
    const absences = buildingAbsences(index, distribution, panels)
    expect(absences.every((a) => a.panel == null && a.reason === 'no-floor')).toBe(true)
    expect(absences.map((a) => a.name)).toEqual(expect.arrayContaining(['TD-UPS1', 'TF-UMAS1', 'TDE-A4']))
    expect(absenceText(absences.find((a) => a.name === 'TD-UPS1')!)).toBe(
      'No tiene medidor (lo mide Tableros TGE-TR1) y los planos no dicen en qué piso está.'
    )
  })
})

describe('edificio de Sanna San Borja', () => {
  it('con varios medidos muestra todo lo que cuelga de ellos y nada más', async () => {
    const layout = await loadBuildingLayout('sanna-san-borja')
    const panels = [
      panelNode(1, 'Tablero General TG-E2'),
      panelNode(2, 'TES-SHAFF'),
      panelNode(3, 'TGN-2°PISO'),
      panelNode(4, 'Tablero General TG-P1'),
      panelNode(5, 'Tablero TGA (N)'),
    ]
    const index = indexBuilding(layout, modelOf(panels))
    const distribution = activeDistribution(index, panels)

    expect([...distribution.roots].sort()).toEqual(['TESSHAFF', 'TGAN', 'TGE2', 'TGN2P', 'TGP1'])
    // El TG-E2 llega del semisótano a la azotea
    expect(distribution.keys).toContain(key('TF-AZ.1'))
    expect(distribution.keys).toContain(key('TE-P4.1'))
    expect(distribution.measuredBy.get(key('TD-D'))).toBe('TGAN')
    // Lo que no depende de ninguno medido queda fuera
    expect(distribution.keys).not.toContain('TGE1')
    expect(distribution.keys).not.toContain(key('TE-P2.3'))

    // La azotea recibe del TG-E2 (semisótano) por el montante
    const floors = floorSummaries(index, distribution)
    const azotea = floors.find((f) => f.id === 'azotea')!
    expect(azotea.keys.length).toBeGreaterThan(5)
    expect(azotea.linkedFloors).toContain('semisotano')
  })

  it('el de la bomba de agua fría no figura en los planos: se dice qué se buscó', async () => {
    const layout = await loadBuildingLayout('sanna-san-borja')
    const baf = panelNode(6, 'Tablero Fuerza y Control Bomba agua Fria (TFC-BAF)')
    const panels = [panelNode(4, 'Tablero General TG-P1'), baf]
    const index = indexBuilding(layout, modelOf(panels))
    const absences = buildingAbsences(index, activeDistribution(index, panels), panels)

    expect(absences.map((a) => a.panel)).toEqual([baf])
    expect(absenceText(absences[0])).toBe('No figura en los planos del edificio: buscamos «TFC-BAF» y no está.')
  })
})
