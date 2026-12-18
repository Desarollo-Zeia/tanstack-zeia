import { describe, expect, it } from 'vitest'
import type { BuildingScene, SceneFloor } from './building-scene'
import { cameraPosition, floorStateOf, frameBuilding, neighborFloor, routeHighlight, walkStart, yawTowards } from './scene-view'

describe('floorStateOf', () => {
  it('sin piso aislado se ven todos; con uno, los de arriba se ocultan y los de abajo quedan apenas', () => {
    expect(floorStateOf({ index: 3 }, null)).toBe('normal')
    expect(floorStateOf({ index: 3 }, { index: 3 })).toBe('focus')
    expect(floorStateOf({ index: 1 }, { index: 3 })).toBe('ghost')
    expect(floorStateOf({ index: 5 }, { index: 3 })).toBe('hidden')
  })

  it('sin aislar, el piso de lo elegido resalta y los de arriba se apagan para no taparlo', () => {
    expect(floorStateOf({ index: 3 }, null, { index: 3 })).toBe('active')
    expect(floorStateOf({ index: 5 }, null, { index: 3 })).toBe('ghost')
    expect(floorStateOf({ index: 1 }, null, { index: 3 })).toBe('normal')
    // Aislar manda sobre lo elegido.
    expect(floorStateOf({ index: 5 }, { index: 3 }, { index: 1 })).toBe('hidden')
  })
})

describe('routeHighlight', () => {
  // A → B → C, y B → D
  const scene = { feederOf: new Map([['B', 'A'], ['C', 'B'], ['D', 'B']]) } as unknown as BuildingScene

  it('marca de dónde le llega la energía y a quién se la pasa', () => {
    const highlight = routeHighlight(scene, 'B')
    expect(highlight.route).toEqual(['A', 'B'])
    expect([...highlight.upstream]).toEqual(['B'])
    expect([...highlight.downstream].sort()).toEqual(['C', 'D'])
  })

  it('sin nada elegido no marca nada', () => {
    expect(routeHighlight(scene, null).route).toEqual([])
  })
})

describe('encuadres', () => {
  it('la vista general mira al centro del edificio desde afuera', () => {
    const framing = frameBuilding({ bounds: { minX: -50, maxX: 50, minZ: -40, maxZ: 40, minY: -3.4, maxY: 25 } })
    expect(framing.target).toEqual([0, expect.closeTo(-3.4 + 28.4 * 0.35, 5), 0])
    const [x, y, z] = cameraPosition(framing)
    expect(Math.hypot(x, y - framing.target[1], z)).toBeCloseTo(framing.distance)
    expect(y).toBeGreaterThan(framing.target[1])
  })
})

describe('recorrido a pie', () => {
  const floor = { center: [0, 0] as [number, number] }

  it('empieza frente al tablero elegido, mirándolo', () => {
    const spot = walkStart(floor, [], { position: [10, 0, 0] })
    expect(spot.x).toBeCloseTo(7)
    expect(spot.z).toBeCloseTo(0)
    // Mirar hacia +x: el frente de la cámara es (−sen(yaw), −cos(yaw)).
    expect(-Math.sin(spot.yaw)).toBeCloseTo(1)
  })

  it('sin tablero elegido, en el centro mirando al más cercano', () => {
    const spot = walkStart(floor, [{ position: [0, 0, 20] }, { position: [0, 0, -5] }], null)
    expect(spot).toMatchObject({ x: 0, z: 0 })
    expect(-Math.cos(spot.yaw)).toBeCloseTo(-1) // hacia −z
    expect(yawTowards(0, 0, 0, -1)).toBeCloseTo(0)
  })

  it('pasa al piso de arriba o de abajo si existe', () => {
    const floors = [{ id: 'ss' }, { id: 'p1' }, { id: 'p2' }] as SceneFloor[]
    expect(neighborFloor(floors, 'p1', 1)?.id).toBe('p2')
    expect(neighborFloor(floors, 'p1', -1)?.id).toBe('ss')
    expect(neighborFloor(floors, 'p2', 1)).toBeNull()
  })
})
