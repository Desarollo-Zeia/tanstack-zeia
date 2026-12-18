import { describe, expect, it } from 'vitest'
import { buildLayerView, type LayerInputs } from '@/features/dashboard/lib/network-layers'
import type { FloorSummary } from '@/features/dashboard/lib/building-feeders'
import { SANNA_MODEL } from '../fixtures'
import type { ScenePanel } from './building-scene'
import { SCENE_COLORS, floorLooks, mixHex, panelLooks } from './scene-appearance'

const INPUTS: LayerInputs = {
  power: { analysis: null, isLoading: false, isError: false },
  unbalance: { ranks: [], isLoading: false, isError: false },
  cost: { sede: [], isLoading: false, isError: false },
  devicesById: new Map(),
  singleDay: true,
}

const scenePanel = (panelId: number, key: string): ScenePanel => ({
  key,
  panelId,
  name: key,
  code: key,
  floorId: 'piso-1',
  position: [0, 0, 0],
  approximate: false,
})

describe('mixHex', () => {
  it('mezcla dos colores', () => {
    expect(mixHex('#000000', '#FFFFFF', 0)).toBe('#000000')
    expect(mixHex('#000000', '#FFFFFF', 1)).toBe('#ffffff')
    expect(mixHex('#000000', '#FFFFFF', 0.5)).toBe('#808080')
    expect(mixHex('#000000', '#FFFFFF', 2)).toBe('#ffffff')
  })
})

describe('panelLooks', () => {
  it('el de mayor consumo va en rojo y los demás en celeste, más intenso cuanto más consumen', () => {
    const view = buildLayerView('consumo', SANNA_MODEL, INPUTS)
    const looks = panelLooks([scenePanel(11, 'top'), scenePanel(12, 'mid'), scenePanel(14, 'low')], view)
    expect(looks.get('top')).toMatchObject({ color: SCENE_COLORS.peak, intensity: 1, badge: 'Mayor consumo' })
    expect(looks.get('mid')!.intensity).toBeCloseTo(120 / 300)
    expect(looks.get('low')!.intensity).toBeLessThan(looks.get('mid')!.intensity)
    expect(looks.get('mid')!.value).toBe('120')
    expect(looks.get('mid')!.unit).toBe('kWh')
  })

  it('sin dato todavía, apagado', () => {
    const looks = panelLooks([scenePanel(999, 'missing')], buildLayerView('consumo', SANNA_MODEL, INPUTS))
    expect(looks.get('missing')).toMatchObject({ color: SCENE_COLORS.idle, muted: true, value: null })
  })
})

describe('floorLooks', () => {
  const floor = (id: string, kwh: number, measured: number): FloorSummary =>
    ({ id, kwh, measured: SANNA_MODEL.panels.slice(0, measured), keys: [], isLoading: false, fedFromSede: false, linkedFloors: [] }) as unknown as FloorSummary

  it('la losa del piso que más consume es la más celeste; sin medidores, blanca', () => {
    const view = buildLayerView('consumo', SANNA_MODEL, INPUTS)
    const looks = floorLooks([floor('a', 300, 2), floor('b', 30, 1), floor('c', 0, 0)], 330, view, [])
    expect(looks.get('c')).toMatchObject({ color: SCENE_COLORS.slab, value: 'sin medidores' })
    expect(looks.get('a')!.value).toBe('300 kWh · 91%')
    const blueOf = (hex: string) => 255 - parseInt(hex.slice(1, 3), 16) // menos rojo = más celeste
    expect(blueOf(looks.get('a')!.color)).toBeGreaterThan(blueOf(looks.get('b')!.color))
    expect(looks.get('a')!.cost).toBeNull()
  })
})
