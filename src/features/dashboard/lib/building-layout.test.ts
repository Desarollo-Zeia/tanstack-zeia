import { describe, expect, it } from 'vitest'
import { loadBuildingLayout } from '../data/buildings'
import {
  chainOf,
  childrenOf,
  codeCandidates,
  codeTokens,
  defaultBuildingPanel,
  findBuildingId,
  indexBuilding,
  levelTag,
  locateInBuilding,
  measuredBy,
  normalizePanelCode,
  resolveBuildingFocus,
  type BuildingLayout,
} from './building-layout'
import { EMPTY_NETWORK_MODEL, pointKey, type NetworkMapModel, type NetworkPanelNode, type NetworkPointNode } from './network-map'

function pointNode(panelId: number, id: number, name: string): NetworkPointNode {
  return {
    key: pointKey(panelId, id),
    id,
    panelId,
    panelName: `Tablero ${panelId}`,
    name,
    deviceName: null,
    kwh: 10,
    shareOfPanel: 50,
    shareOfSede: 25,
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

function panelNode(id: number, name: string, points: NetworkPointNode[] = []): NetworkPanelNode {
  return {
    key: `panel-${id}`,
    id,
    name,
    typeLabel: '',
    isSinglePhase: false,
    status: 'ready',
    kwh: 20,
    shareOfSede: 50,
    isPeak: false,
    mainMeterName: null,
    mainMeterId: null,
    points,
  }
}

function modelOf(panels: NetworkPanelNode[]): NetworkMapModel {
  return { ...EMPTY_NETWORK_MODEL, panels, isComplete: true }
}

// Sede → TG-E1 (semisótano) → TGN-2°PISO (semisótano) → TE-P2.1 y TE-P2.2 (piso 2)
const LAYOUT: BuildingLayout = {
  id: 'demo',
  name: 'Demo',
  source: 'prueba',
  levels: [
    { id: 'piso-2', label: 'Piso 2', plan: 'piso-2' },
    { id: 'semisotano', label: 'Semisótano', plan: 'semisotano' },
  ],
  plans: { 'piso-2': { w: 600, h: 400 }, semisotano: { w: 600, h: 400 } },
  panels: [
    { code: 'TG-E1', level: 'semisotano', pos: [10, 10] },
    { code: 'TGN-2°PISO', level: 'semisotano', parent: 'TG-E1' },
    { code: 'TE-P2.1', level: 'piso-2', pos: [100, 50], parent: 'TGN-2°PISO' },
    { code: 'TE-P2.2', level: 'piso-2', pos: [300, 50], parent: 'TGN-2°PISO' },
    { code: 'T-MICROBIOLOGIA', level: 'piso-2', label: 'T.MICROB' },
  ],
}

describe('normalizePanelCode', () => {
  it('cruza las formas en que planos y plataforma escriben el mismo tablero', () => {
    expect(normalizePanelCode('TGN-2°PISO')).toBe(normalizePanelCode('TGN 2° P'))
    expect(normalizePanelCode('Tablero TE-P2.1')).toBe('TEP21')
    expect(normalizePanelCode('tes(ups)-p2.1')).toBe('TESUPSP21')
    expect(normalizePanelCode('TF-Esterilización')).toBe('TFESTERILIZACION')
  })

  it('no confunde tableros distintos del mismo piso', () => {
    expect(normalizePanelCode('TE-P2.1')).not.toBe(normalizePanelCode('TES-P2.1'))
    expect(normalizePanelCode('TES-P2.1')).not.toBe(normalizePanelCode('TES(UPS)-P2.1'))
  })
})

describe('findBuildingId', () => {
  it('reconoce la sede San Borja de Sanna por el nombre de la empresa', () => {
    expect(findBuildingId('San Borja', ['SANNA'])).toBe('sanna-san-borja')
    expect(findBuildingId('Clínica Sanna San Borja', [])).toBe('sanna-san-borja')
  })

  it('no le muestra el edificio a otra empresa con una sede en San Borja', () => {
    expect(findBuildingId('San Borja', ['BanBif'])).toBeNull()
    expect(findBuildingId('Salaverry', ['SANNA'])).toBeNull()
    expect(findBuildingId(null, ['SANNA'])).toBeNull()
  })

  it('reconoce la tienda Oechsle de Salaverry, con la empresa como Oechsle o como Tiendas Peruanas', () => {
    expect(findBuildingId('Salaverry', ['TIENDAS PERUANAS S.A.'])).toBe('oechsle-salaverry')
    expect(findBuildingId('Salaverry', ['Oechsle'])).toBe('oechsle-salaverry')
    expect(findBuildingId('Oechsle Salaverry', [])).toBe('oechsle-salaverry')
    expect(findBuildingId('Primavera', ['Oechsle'])).toBeNull()
  })
})

describe('levelTag', () => {
  it('sigla de cada nivel: sótanos con su número, pisos y azotea', () => {
    const tag = (id: string, label = id) => levelTag({ id, label, plan: id })
    expect(tag('semisotano', 'Semisótano')).toBe('SS')
    expect(tag('sotano-1', 'Sótano 1')).toBe('S1')
    expect(tag('sotano-2', 'Sótano 2')).toBe('S2')
    expect(tag('piso-3', 'Piso 3')).toBe('P3')
    expect(tag('azotea', 'Azotea · piso 7')).toBe('AZ')
  })
})

describe('indexBuilding', () => {
  it('une los tableros de los planos con los tableros de la plataforma (los puntos no cuentan)', () => {
    const feeder = pointNode(7, 70, 'TE-P2.1')
    const model = modelOf([panelNode(7, 'TGN 2° Piso', [feeder, pointNode(7, 71, 'Bomba de agua')])])
    const index = indexBuilding(LAYOUT, model)

    expect(index.codeByPanelId.get(7)).toBe('TGN2P')
    expect(index.measured.get('TGN2P')?.id).toBe(7)
    // Un punto con el nombre de un tablero no lo marca como medido.
    expect(index.measured.has('TEP21')).toBe(false)
    expect(index.measured.size).toBe(1)
  })

  it('encuentra el tablero también por su rótulo en el plano', () => {
    const index = indexBuilding(LAYOUT, modelOf([panelNode(9, 'T.MICROB')]))
    expect(index.codeByPanelId.get(9)).toBe('TMICROBIOLOGIA')
  })

  it('encuentra el código dentro de un nombre descriptivo de la plataforma', () => {
    const index = indexBuilding(LAYOUT, modelOf([panelNode(3, 'Tablero General TG-E1'), panelNode(4, 'Tablero Bombas (TE-P2.2)')]))
    expect(index.codeByPanelId.get(3)).toBe('TGE1')
    expect(index.codeByPanelId.get(4)).toBe('TEP22')
  })
})

describe('codeCandidates', () => {
  it('prueba el nombre completo y después los códigos que trae adentro', () => {
    expect(codeCandidates('Tablero General TG-RT')).toEqual(['GENERALTGRT', 'TGRT'])
    expect(codeCandidates('Tablero Fuerza y Control Bomba agua Fria (TFC-BAF)')).toContain('TFCBAF')
    expect(codeCandidates('Tablero TGA (N)')).toEqual(['TGAN'])
    // "P1" suelto no es un código de tablero
    expect(codeCandidates('Bombas P1')).toEqual(['BOMBASP1'])
  })
})

describe('codeTokens', () => {
  it('saca los códigos del nombre como están escritos: así se dice qué se buscó en los planos', () => {
    expect(codeTokens('Tablero Fuerza y Control Bomba agua Fria (TFC-BAF)')).toEqual(['TFC-BAF'])
    expect(codeTokens('Tablero General TG-RT')).toEqual(['TG-RT'])
    expect(codeTokens('Tablero TGA (N)')).toEqual([])
    expect(codeTokens('Tablero Bombas')).toEqual([])
  })
})

describe('cadena de alimentación', () => {
  const index = indexBuilding(LAYOUT, modelOf([panelNode(5, 'TG-E1')]))

  it('va del primer tablero de la cadena hasta el elegido', () => {
    expect(chainOf(index, 'TEP22').map((p) => p.code)).toEqual(['TG-E1', 'TGN-2°PISO', 'TE-P2.2'])
  })

  it('dice qué tablero medido registra la energía de uno sin medidor', () => {
    expect(measuredBy(index, 'TEP22')).toMatchObject({ panel: { code: 'TG-E1' }, network: { id: 5 } })
    expect(measuredBy(indexBuilding(LAYOUT, modelOf([])), 'TEP22')).toBeNull()
  })

  it('lista los tableros que cuelgan de uno', () => {
    expect(childrenOf(index, 'TGN2P').map((p) => p.code)).toEqual(['TE-P2.1', 'TE-P2.2'])
  })

  it('no se cuelga si los planos tienen un ciclo: lo corta y deja a uno como inicio', () => {
    const loop = indexBuilding(
      {
        ...LAYOUT,
        panels: [
          { code: 'TA', level: null, parent: 'TB' },
          { code: 'TB', level: null, parent: 'TA' },
        ],
      },
      modelOf([])
    )
    // Los dos alimentan a uno: queda como inicio el primero por código
    expect(chainOf(loop, 'TA').map((p) => p.code)).toEqual(['TA'])
    expect(chainOf(loop, 'TB').map((p) => p.code)).toEqual(['TA', 'TB'])
    expect(childrenOf(loop, 'TB')).toEqual([])
  })
})

describe('locateInBuilding', () => {
  const feeder = pointNode(7, 70, 'TE-P2.1')
  const panel = panelNode(7, 'TGN-2°PISO', [feeder])
  const index = indexBuilding(LAYOUT, modelOf([panel]))

  it('ubica el tablero elegido en la red y, para un punto, el tablero donde está su medidor', () => {
    expect(locateInBuilding(index, { kind: 'panel', panel }, null)).toBe('TGN2P')
    expect(locateInBuilding(index, { kind: 'point', panel, point: feeder }, null)).toBe('TGN2P')
    expect(locateInBuilding(index, { kind: 'none' }, null)).toBeNull()
  })

  it('con ?ubicar= manda el tablero de los planos, aunque esté escrito distinto', () => {
    expect(locateInBuilding(index, { kind: 'none' }, 'te p2.2')).toBe('TEP22')
    expect(locateInBuilding(index, { kind: 'none' }, 'NO-EXISTE')).toBeNull()
  })
})

describe('defaultBuildingPanel', () => {
  it('abre el primero de la sede que figura en los planos con su piso', () => {
    const notInPlans = panelNode(1, 'Tablero Bombas Externas')
    const general = panelNode(2, 'Tablero General TG-E1')
    const index = indexBuilding(LAYOUT, modelOf([notInPlans, general]))
    expect(defaultBuildingPanel(index, [notInPlans, general])?.id).toBe(2)
  })

  it('si ninguno figura en los planos, el primero; sin tableros, ninguno', () => {
    const a = panelNode(1, 'Tablero Bombas Externas')
    const index = indexBuilding(LAYOUT, modelOf([a]))
    expect(defaultBuildingPanel(index, [a])?.id).toBe(1)
    expect(defaultBuildingPanel(index, [])).toBeNull()
  })
})

describe('resolveBuildingFocus', () => {
  const point = pointNode(7, 70, 'Bomba de agua')
  const panel = panelNode(7, 'TGN-2°PISO', [point])
  const general = panelNode(5, 'TG-E1')
  const panels = [general, panel]
  const index = indexBuilding(LAYOUT, modelOf(panels))

  it('sin nada elegido abre un tablero con medidor en su plano', () => {
    expect(resolveBuildingFocus(index, panels, { kind: 'none' }, null, null)).toEqual({
      panel: general,
      isDefault: true,
      locatedKey: 'TGE1',
      floorId: null,
    })
  })

  it('el tablero o el punto de la URL mandan sobre el de entrada', () => {
    expect(resolveBuildingFocus(index, panels, { kind: 'panel', panel }, null, null)).toMatchObject({ panel, isDefault: false, locatedKey: 'TGN2P' })
    expect(resolveBuildingFocus(index, panels, { kind: 'point', panel, point }, null, null)).toMatchObject({ panel, isDefault: false })
  })

  it('un tablero sin medidor ubicado o un piso abierto dejan la lista de pisos, sin tablero abierto', () => {
    expect(resolveBuildingFocus(index, panels, { kind: 'none' }, 'TE-P2.2', null)).toEqual({
      panel: null,
      isDefault: false,
      locatedKey: 'TEP22',
      floorId: null,
    })
    expect(resolveBuildingFocus(index, panels, { kind: 'none' }, null, 'piso-2')).toMatchObject({ panel: null, floorId: 'piso-2' })
    // Con el detalle de la sede abierto tampoco se elige un tablero por su cuenta
    expect(resolveBuildingFocus(index, panels, { kind: 'sede' }, null, null)).toMatchObject({ panel: null, isDefault: false })
  })

  it('un piso o un código que no está en los planos no cuenta: abre el de entrada', () => {
    expect(resolveBuildingFocus(index, panels, { kind: 'none' }, null, 'piso-99')).toMatchObject({ panel: general, isDefault: true })
    expect(resolveBuildingFocus(index, panels, { kind: 'none' }, 'NO-EXISTE', null)).toMatchObject({ panel: general, isDefault: true })
  })
})

describe('planos de Sanna San Borja', () => {
  it('cada tablero apunta a un piso que existe y su posición cae dentro del plano', async () => {
    const layout = await loadBuildingLayout('sanna-san-borja')
    const levels = new Map(layout.levels.map((l) => [l.id, l]))
    expect(layout.panels.length).toBeGreaterThan(100)
    for (const panel of layout.panels) {
      if (panel.level == null) continue
      const level = levels.get(panel.level)
      expect(level, panel.code).toBeDefined()
      const size = layout.plans[level!.plan]
      expect(size, panel.code).toBeDefined()
      if (panel.pos) {
        expect(panel.pos[0]).toBeGreaterThanOrEqual(0)
        expect(panel.pos[0]).toBeLessThanOrEqual(size.w)
        expect(panel.pos[1]).toBeGreaterThanOrEqual(0)
        expect(panel.pos[1]).toBeLessThanOrEqual(size.h)
      }
    }
  })
})

describe('datos de Oechsle Salaverry', () => {
  it('cada tablero apunta a un piso que existe y cuelga de uno que está en los datos', async () => {
    const layout = await loadBuildingLayout('oechsle-salaverry')
    const levels = new Set(layout.levels.map((l) => l.id))
    const codes = layout.panels.map((p) => p.code)
    expect(new Set(codes).size).toBe(codes.length)
    for (const panel of layout.panels) {
      if (panel.level != null) expect(levels.has(panel.level), panel.code).toBe(true)
      if (panel.parent) expect(codes, panel.code).toContain(panel.parent)
    }
  })

  it('cruza los tableros con sus nombres en la plataforma', async () => {
    const layout = await loadBuildingLayout('oechsle-salaverry')
    const panels = [panelNode(4, 'TG-TR1'), panelNode(39, 'TG-TR2 (TF-AA) - HVAC'), panelNode(34, 'TTA-TR1'), panelNode(35, 'Tableros TGE-TR1')]
    const index = indexBuilding(layout, modelOf(panels))

    expect(panels.map((p) => index.codeByPanelId.get(p.id))).toEqual(['TGTR1', 'TGTR2', 'TTATR1', 'TGETR1'])
    // La emergencia sale de TG-TR1, pasa por la transferencia automática y llega a TGE-TR1
    expect(chainOf(index, 'TGETR1').map((p) => p.code)).toEqual(['TG-TR1', 'TTA-TR1', 'TGE-TR1'])
  })
})
