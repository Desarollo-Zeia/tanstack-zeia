import { describe, expect, it } from 'vitest'
import { buildWallGrid, collides, findFreeSpot, findViewpoint, hasClearPath, hasLineOfSight, moveWithCollision } from './walk-collision'

// Un muro de 10 m sobre x = 5 (de z = 0 a z = 10) y otro a lo largo de z = 10.
const GRID = buildWallGrid(new Float32Array([5, 0, 5, 10, 0, 10, 10, 10]))
const RADIUS = 0.3

describe('walk-collision', () => {
  it('choca solo cerca de un muro', () => {
    expect(collides(GRID, 4.8, 5, RADIUS)).toBe(true)
    expect(collides(GRID, 4, 5, RADIUS)).toBe(false)
    expect(collides(GRID, 20, 20, RADIUS)).toBe(false)
  })

  it('se detiene antes del muro, sin atravesarlo aunque el paso sea largo', () => {
    const [x, z] = moveWithCollision(GRID, [2, 5], [8, 5], RADIUS)
    expect(x).toBeLessThan(5 - RADIUS + 0.01)
    expect(x).toBeGreaterThan(4)
    expect(z).toBe(5)
  })

  it('se desliza a lo largo del muro cuando avanza en diagonal', () => {
    const [x, z] = moveWithCollision(GRID, [4, 5], [6, 7], RADIUS)
    expect(x).toBeLessThan(5)
    expect(z).toBeCloseTo(7)
  })

  it('busca el lugar libre más cercano si se empieza dentro de un muro', () => {
    const [x, z] = findFreeSpot(GRID, [5, 5], RADIUS)
    expect(collides(GRID, x, z, RADIUS)).toBe(false)
    expect(Math.hypot(x - 5, z - 5)).toBeLessThanOrEqual(1)
  })

  it('sabe si un muro tapa la vista', () => {
    expect(hasLineOfSight(GRID, [2, 5], [8, 5])).toBe(false)
    expect(hasLineOfSight(GRID, [2, 5], [4, 2])).toBe(true)
  })

  it('mirar por la rendija entre dos muros que casi se tocan no cuenta como paso libre', () => {
    // Dos muros sobre x = 5 con 4 cm de separación entre z = 4.98 y z = 5.02.
    const gap = buildWallGrid(new Float32Array([5, 0, 5, 4.98, 5, 5.02, 5, 10]))
    expect(hasLineOfSight(gap, [2, 5], [8, 5])).toBe(true)
    expect(hasClearPath(gap, [2, 5], [8, 5], 0.2)).toBe(false)
    expect(hasClearPath(gap, [2, 5], [4, 2], 0.2)).toBe(true)
  })

  it('para mirar un tablero busca un lugar libre del mismo lado del muro', () => {
    const spot = findViewpoint(GRID, [4.5, 5], 0.5)
    expect(spot).not.toBeNull()
    const [x, z] = spot!
    expect(x).toBeLessThan(5)
    expect(collides(GRID, x, z, 0.5)).toBe(false)
    expect(hasLineOfSight(GRID, [x, z], [4.5, 5])).toBe(true)
  })
})
