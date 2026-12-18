import { describe, expect, it } from 'vitest'
import { loadBuildingLayout, loadFloorPlan } from '@/features/dashboard/data/buildings'
import { indexBuilding, type BuildingLayout, type FloorPlan } from '@/features/dashboard/lib/building-layout'
import { activeDistribution } from '@/features/dashboard/lib/building-feeders'
import type { NetworkMapModel } from '@/features/dashboard/lib/network-map'
import { SALAVERRY_MODEL, SANNA_MODEL } from '../fixtures'
import {
  CABINET,
  DEFAULT_SCENE_SETTINGS,
  buildScene,
  buildShell,
  downstreamKeys,
  panelsPerFloor,
  schematicCount,
  sceneSettings,
  upstreamRoute,
} from './building-scene'

async function loadPlans(layout: BuildingLayout): Promise<Map<string, FloorPlan>> {
  const plans = new Map<string, FloorPlan>()
  for (const level of layout.levels) {
    if (layout.plans[level.plan]) plans.set(level.plan, await loadFloorPlan(layout.id, level.plan))
  }
  return plans
}

async function sceneOf(buildingId: string, model: NetworkMapModel) {
  const layout = await loadBuildingLayout(buildingId)
  const plans = await loadPlans(layout)
  const index = indexBuilding(layout, model)
  const distribution = activeDistribution(index, model.panels)
  const shell = buildShell(layout, plans, schematicCount(layout, plans, panelsPerFloor(index, distribution)))
  return { layout, shell, scene: buildScene(shell, layout, index, distribution) }
}

describe('sceneSettings', () => {
  it('toma las medidas del edificio y completa las que faltan', () => {
    expect(sceneSettings({})).toEqual(DEFAULT_SCENE_SETTINGS)
    expect(sceneSettings({ model3d: { floorHeight: 4.5, wallHeight: -1 } })).toEqual({ ...DEFAULT_SCENE_SETTINGS, floorHeight: 4.5 })
  })
})

describe('Sanna San Borja (con planos)', () => {
  it('apila los pisos de abajo hacia arriba, con el piso 1 a nivel del terreno', async () => {
    const { shell } = await sceneOf('sanna-san-borja', SANNA_MODEL)
    expect(shell.schematic).toBe(false)
    expect(shell.floors.map((floor) => floor.tag)).toEqual(['SS', 'P1', 'P2', 'P3', 'P4', 'P5', 'P6', 'P7', 'AZ'])
    expect(shell.floors.map((floor) => floor.elevation)).toEqual([-3.2, 0, 3.2, 6.4, 9.6, 12.8, 16, 19.2, 22.4].map((v) => expect.closeTo(v, 6)))
    expect(shell.floors[0].belowGround).toBe(true)
    // Centrado en el origen.
    expect((shell.bounds.minX + shell.bounds.maxX) / 2).toBeCloseTo(0)
    expect((shell.bounds.minZ + shell.bounds.maxZ) / 2).toBeCloseTo(0)
    for (const floor of shell.floors) {
      expect(floor.hasPlan).toBe(true)
      expect(floor.walls.length % 4).toBe(0)
      expect(floor.walls.length).toBeGreaterThan(1000)
      expect(floor.slab.length).toBeGreaterThan(0)
    }
  })

  it('con los offsets de los planos, los pisos de la torre quedan uno sobre otro', async () => {
    const { shell } = await sceneOf('sanna-san-borja', SANNA_MODEL)
    const tower = shell.floors.filter((floor) => ['piso-6', 'piso-7', 'azotea'].includes(floor.id))
    for (const floor of tower) {
      expect(Math.abs(floor.bounds.minX - tower[0].bounds.minX), floor.id).toBeLessThan(1.5)
      expect(Math.abs(floor.bounds.maxX - tower[0].bounds.maxX), floor.id).toBeLessThan(1.5)
    }
  })

  it('pone solo los tableros con medidor que tienen piso, en su lugar del plano', async () => {
    const { scene } = await sceneOf('sanna-san-borja', SANNA_MODEL)
    const byName = new Map(scene.panels.map((panel) => [panel.name, panel]))
    expect([...byName.keys()].sort()).toEqual(
      ['Tablero General TG-RT', 'Tablero TG-E2', 'TES-01', 'TES-02', 'TES-COC', 'TGN-2°PISO'].sort()
    )
    // TES-COC (semisótano) queda justo debajo de TES-01 (piso 1): mismo lugar del plano corrido por los offsets.
    const tes01 = byName.get('TES-01')!
    const coc = byName.get('TES-COC')!
    expect(tes01.floorId).toBe('piso-1')
    expect(coc.floorId).toBe('semisotano')
    expect(coc.position[0]).toBeCloseTo(tes01.position[0], 5)
    expect(Math.abs(coc.position[2] - tes01.position[2])).toBeCloseTo(0.5, 5)
    expect(tes01.position[1]).toBe(0)
    expect(coc.position[1]).toBeCloseTo(-3.2)
    expect(tes01.approximate).toBe(false)
    // TGN-2°PISO no tiene posición en el plano: va en el borde de la losa del semisótano, marcado como aproximado.
    const tgn = byName.get('TGN-2°PISO')!
    expect(tgn.approximate).toBe(true)
    expect(tgn.floorId).toBe('semisotano')
    expect(scene.floorsById.get('semisotano')!.edge).toContainEqual([tgn.position[0], tgn.position[2]])
  })

  it('une los tableros con medidor con su alimentador, también entre pisos', async () => {
    const { scene } = await sceneOf('sanna-san-borja', SANNA_MODEL)
    const key = (name: string) => scene.panels.find((panel) => panel.name === name)!.key
    const tes01 = key('TES-01')
    const tes02 = key('TES-02')
    const coc = key('TES-COC')
    const tge2 = key('Tablero TG-E2')

    expect(Object.fromEntries(scene.feederOf)).toEqual({ [tes01]: tge2, [tes02]: tes01, [coc]: tes02 })
    expect(scene.feeders).toHaveLength(3)
    const fromSemisotano = scene.feeders.find((feeder) => feeder.to === tes01)!
    expect(fromSemisotano.crossFloor).toBe(true)
    const sameFloor = scene.feeders.find((feeder) => feeder.to === tes02)!
    expect(sameFloor.crossFloor).toBe(false)

    // Del alimentado (arriba de su gabinete) al que lo alimenta, bajando por el montante a la bandeja del semisótano.
    const child = scene.panelsByKey.get(tes01)!
    const parent = scene.panelsByKey.get(tge2)!
    const [first, second] = fromSemisotano.points
    const last = fromSemisotano.points[fromSemisotano.points.length - 1]
    expect(first).toEqual([child.position[0], child.position[1] + CABINET.height, child.position[2]])
    expect(second[0]).toBe(child.position[0])
    expect(second[1]).toBeLessThan(0) // bajo el piso 1: la bandeja del semisótano
    expect(last).toEqual([parent.position[0], parent.position[1] + CABINET.height, parent.position[2]])
    // Solo tramos rectos (vertical, en x o en z).
    for (let i = 1; i < fromSemisotano.points.length; i++) {
      const [a, b] = [fromSemisotano.points[i - 1], fromSemisotano.points[i]]
      expect([a[0] !== b[0], a[1] !== b[1], a[2] !== b[2]].filter(Boolean)).toHaveLength(1)
    }

    // TG-RT no tiene alimentador conocido: no lleva línea de llegada.
    expect(scene.feederOf.has(key('Tablero General TG-RT'))).toBe(false)
  })

  it('arma la ruta de la energía (del inicio de la rama al tablero) y lo que alimenta', async () => {
    const { scene } = await sceneOf('sanna-san-borja', SANNA_MODEL)
    const key = (name: string) => scene.panels.find((panel) => panel.name === name)!.key
    expect(upstreamRoute(scene.feederOf, key('TES-COC'))).toEqual([key('Tablero TG-E2'), key('TES-01'), key('TES-02'), key('TES-COC')])
    expect(downstreamKeys(scene.feederOf, key('TES-01'))).toEqual(new Set([key('TES-02'), key('TES-COC')]))
    expect(upstreamRoute(scene.feederOf, key('Tablero General TG-RT'))).toEqual([key('Tablero General TG-RT')])
  })
})

describe('Oechsle Salaverry (sin planos: esquemático)', () => {
  it('apila rectángulos iguales y pone los tableros de cada piso en una grilla', async () => {
    const { shell, scene } = await sceneOf('oechsle-salaverry', SALAVERRY_MODEL)
    expect(shell.schematic).toBe(true)
    expect(shell.floors.map((floor) => floor.tag)).toEqual(['S2', 'S1', 'P1', 'P2', 'P3', 'P4', 'P5', 'P6', 'AZ'])
    expect(shell.floors[2].elevation).toBe(0)
    expect(new Set(shell.floors.map((floor) => JSON.stringify(floor.bounds))).size).toBe(1)
    expect(shell.floors.every((floor) => !floor.hasPlan && floor.walls.length === 0)).toBe(true)

    const sotano = scene.panels.filter((panel) => panel.floorId === 'sotano-1')
    expect(sotano.map((panel) => panel.name).sort()).toEqual(['TG-TR1', 'TGE-TR1', 'TTA-TR1'])
    expect(sotano.every((panel) => !panel.approximate)).toBe(true)
    const spots = new Set(scene.panels.map((panel) => `${panel.floorId}:${panel.position[0]}:${panel.position[2]}`))
    expect(spots.size).toBe(scene.panels.length)
  })

  it('el TF-ASC1 (piso 6) recibe del TGE-TR1, saltando el TD-FE sin medidor', async () => {
    const { scene } = await sceneOf('oechsle-salaverry', SALAVERRY_MODEL)
    const key = (name: string) => scene.panels.find((panel) => panel.name === name)!.key
    expect(scene.feederOf.get(key('TF-ASC1'))).toBe(key('TGE-TR1'))
    expect(upstreamRoute(scene.feederOf, key('TF-ASC1'))).toEqual([key('TG-TR1'), key('TTA-TR1'), key('TGE-TR1'), key('TF-ASC1')])
  })
})
