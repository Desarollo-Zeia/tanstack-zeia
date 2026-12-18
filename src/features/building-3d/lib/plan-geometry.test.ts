import { describe, expect, it } from 'vitest'
import { loadBuildingLayout, loadFloorPlan } from '@/features/dashboard/data/buildings'
import { WALL_OPTIONS, floorFootprint, isInsideFootprint, mergeCells, parsePlanPath, planWalls, segmentLength, type Segment } from './plan-geometry'

/** Cuarto de 10 × 8 m (en decímetros) con una puerta de 1 m en la fachada de abajo. */
const ROOM: Segment[] = [
  [0, 0, 100, 0],
  [100, 0, 100, 80],
  [100, 80, 60, 80],
  [50, 80, 0, 80],
  [0, 80, 0, 0],
]

const cellsInside = (inside: Uint8Array) => inside.reduce((sum, value) => sum + value, 0)

describe('parsePlanPath', () => {
  it('lee rectas absolutas y relativas, con los pares que siguen a un M', () => {
    const { segments, unsupported } = parsePlanPath('M10 20l5 0l0-5M0 0 10 0')
    expect(segments).toEqual([
      [10, 20, 15, 20],
      [15, 20, 15, 15],
      [0, 0, 10, 0],
    ])
    expect(unsupported).toEqual([])
  })

  it('entiende H, V, Z y números pegados (1-2, .5.5)', () => {
    const { segments } = parsePlanPath('M0 0H10V10h-5v-5Zm.5.5l1-2')
    expect(segments).toEqual([
      [0, 0, 10, 0],
      [10, 0, 10, 10],
      [10, 10, 5, 10],
      [5, 10, 5, 5],
      [5, 5, 0, 0],
      [0.5, 0.5, 1.5, -1.5],
    ])
  })

  it('avisa de los comandos que no lee (curvas)', () => {
    expect(parsePlanPath('M0 0C1 1 2 2 3 3L4 4').unsupported).toEqual(['C'])
  })
})

describe('planWalls', () => {
  it('no levanta trazos mínimos (arcos de puertas) y separa la X de un vacío', () => {
    const shaft: Segment[] = [
      [200, 200, 260, 260],
      [260, 200, 200, 260],
    ]
    const { walls, voids } = planWalls([...ROOM, [10, 10, 11, 11], ...shaft, [300, 0, 380, 50]])
    expect(walls).toHaveLength(ROOM.length + 1) // la diagonal suelta sí es un muro
    expect(walls.some((wall) => segmentLength(wall) < 3)).toBe(false)
    expect(voids).toEqual([{ x: 200, y: 200, w: 60, h: 60 }])
  })
})

describe('arcos de puertas', () => {
  it('no son muros: varios tramos cortos en diagonal; una columna (tramos rectos) sí', () => {
    // Arco de una puerta (como en los planos: M y tramos l de menos de 80 cm) y una columna de 50 × 50 cm.
    const parsed = parsePlanPath('M0 0l100 0M50 0l-1-3l-2-4l-3-3l-4-1M200 200l5 0l0 5l-5 0l0-5')
    const { walls } = planWalls(parsed.segments, undefined, parsed.subpathOf)
    expect(walls).toEqual([
      [0, 0, 100, 0],
      [200, 200, 205, 200],
      [205, 200, 205, 205],
      [205, 205, 200, 205],
      [200, 205, 200, 200],
    ])
  })
})

describe('floorFootprint', () => {
  it('la losa es lo encerrado por los muros, con la puerta de la fachada cerrada', () => {
    const footprint = floorFootprint(planWalls(ROOM), { w: 100, h: 80 })
    // 10 × 8 celdas de 1 m más el borde del muro de la derecha y el de abajo.
    expect(cellsInside(footprint.inside)).toBeGreaterThanOrEqual(80)
    expect(cellsInside(footprint.inside)).toBeLessThanOrEqual(99)
    expect(isInsideFootprint(footprint, 50, 40)).toBe(true)
    expect(isInsideFootprint(footprint, 55, 79)).toBe(true) // la puerta
    // El muro de la derecha ocupa la celda [100, 110): el centro queda medio metro corrido.
    expect(Math.abs(footprint.center[0] - 50)).toBeLessThanOrEqual(5)
    expect(footprint.edge.length).toBeGreaterThan(20)
  })

  it('no pone losa en los vacíos marcados con X ni en marcas sueltas fuera del edificio', () => {
    const walls = planWalls([...ROOM, [20, 20, 40, 40], [40, 20, 20, 40], [200, 200, 205, 200]], { ...WALL_OPTIONS, voidDiagonal: 20 })
    const footprint = floorFootprint(walls, { w: 210, h: 210 })
    expect(isInsideFootprint(footprint, 30, 30)).toBe(false)
    expect(isInsideFootprint(footprint, 202, 200)).toBe(false)
    expect(isInsideFootprint(footprint, 70, 50)).toBe(true)
  })

  it('une las celdas en rectángulos que cubren lo mismo', () => {
    const inside = new Uint8Array([0, 0, 0, 0, 0, 1, 1, 0, 0, 1, 1, 0, 0, 1, 0, 0])
    const rects = mergeCells(inside, 4, 4, 10, 1)
    expect(rects).toEqual([
      { x: 0, y: 0, w: 20, h: 20 },
      { x: 0, y: 20, w: 10, h: 10 },
    ])
  })
})

describe('planos de Sanna San Borja', () => {
  it('solo usan M y l, y cada piso tiene losa en la mayor parte de su plano', async () => {
    const layout = await loadBuildingLayout('sanna-san-borja')
    for (const level of layout.levels) {
      const plan = await loadFloorPlan(layout.id, level.plan)
      const parsed = parsePlanPath(plan.d)
      expect(parsed.unsupported, level.id).toEqual([])
      expect([...new Set(plan.d.match(/[A-Za-z]/g))].sort(), level.id).toEqual(['M', 'l'])

      const size = layout.plans[level.plan]
      const footprint = floorFootprint(planWalls(parsed.segments, undefined, parsed.subpathOf), size)
      const area = cellsInside(footprint.inside) * (footprint.cell / 10) ** 2 // m²
      const planArea = (size.w / 10) * (size.h / 10)
      expect(area, level.id).toBeGreaterThan(planArea * 0.3)
      expect(area, level.id).toBeLessThan(planArea * 1.05)
    }
  })
})
