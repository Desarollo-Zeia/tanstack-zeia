/**
 * Choque con los muros en el recorrido a pie del Edificio 3D: la persona es un
 * círculo en planta y los muros, segmentos (metros). Una grilla reparte los
 * muros para no revisarlos todos en cada paso.
 */

export interface WallGrid {
  cell: number
  /** Muros: x1, z1, x2, z2 de cada uno, seguidos. */
  walls: Float32Array
  /** Celda "c:r" → índices de los muros que la tocan. */
  buckets: Map<string, number[]>
}

const key = (c: number, r: number) => `${c}:${r}`

export function buildWallGrid(walls: Float32Array, cell = 2): WallGrid {
  const buckets = new Map<string, number[]>()
  for (let i = 0; i < walls.length; i += 4) {
    const x1 = walls[i]
    const z1 = walls[i + 1]
    const x2 = walls[i + 2]
    const z2 = walls[i + 3]
    const c0 = Math.floor(Math.min(x1, x2) / cell)
    const c1 = Math.floor(Math.max(x1, x2) / cell)
    const r0 = Math.floor(Math.min(z1, z2) / cell)
    const r1 = Math.floor(Math.max(z1, z2) / cell)
    for (let c = c0; c <= c1; c++) {
      for (let r = r0; r <= r1; r++) {
        const bucket = buckets.get(key(c, r))
        if (bucket) bucket.push(i)
        else buckets.set(key(c, r), [i])
      }
    }
  }
  return { cell, walls, buckets }
}

function distanceToSegment(px: number, pz: number, x1: number, z1: number, x2: number, z2: number): number {
  const dx = x2 - x1
  const dz = z2 - z1
  const lengthSq = dx * dx + dz * dz
  const t = lengthSq > 0 ? Math.max(0, Math.min(1, ((px - x1) * dx + (pz - z1) * dz) / lengthSq)) : 0
  return Math.hypot(px - (x1 + t * dx), pz - (z1 + t * dz))
}

/** Un círculo de radio `radius` en (x, z) toca algún muro. */
export function collides(grid: WallGrid, x: number, z: number, radius: number): boolean {
  const { cell, walls, buckets } = grid
  const c0 = Math.floor((x - radius) / cell)
  const c1 = Math.floor((x + radius) / cell)
  const r0 = Math.floor((z - radius) / cell)
  const r1 = Math.floor((z + radius) / cell)
  for (let c = c0; c <= c1; c++) {
    for (let r = r0; r <= r1; r++) {
      for (const i of buckets.get(key(c, r)) ?? []) {
        if (distanceToSegment(x, z, walls[i], walls[i + 1], walls[i + 2], walls[i + 3]) < radius) return true
      }
    }
  }
  return false
}

/**
 * Hasta dónde se puede ir de `from` hacia `to` sin atravesar muros. El paso se
 * parte en tramos cortos (los muros no tienen espesor) y, si choca, se desliza
 * a lo largo del muro (solo en x o solo en z).
 */
export function moveWithCollision(
  grid: WallGrid,
  from: readonly [number, number],
  to: readonly [number, number],
  radius: number
): [number, number] {
  const distance = Math.hypot(to[0] - from[0], to[1] - from[1])
  const steps = Math.max(1, Math.ceil(distance / (radius / 2)))
  let x = from[0]
  let z = from[1]
  const sx = (to[0] - from[0]) / steps
  const sz = (to[1] - from[1]) / steps
  for (let i = 0; i < steps; i++) {
    if (!collides(grid, x + sx, z + sz, radius)) {
      x += sx
      z += sz
    } else if (sx !== 0 && !collides(grid, x + sx, z, radius)) {
      x += sx
    } else if (sz !== 0 && !collides(grid, x, z + sz, radius)) {
      z += sz
    } else {
      break
    }
  }
  return [x, z]
}

/**
 * El lugar libre más cercano a `near` (sin muros a menos de `radius`), buscando
 * en anillos cada medio metro hasta `maxDistance`. Sin lugar libre, `near`.
 */
export function findFreeSpot(
  grid: WallGrid,
  near: readonly [number, number],
  radius: number,
  maxDistance = 20,
  accept: (x: number, z: number) => boolean = () => true
): [number, number] {
  if (!collides(grid, near[0], near[1], radius) && accept(near[0], near[1])) return [near[0], near[1]]
  for (let ring = 0.5; ring <= maxDistance; ring += 0.5) {
    const count = Math.max(8, Math.round((2 * Math.PI * ring) / 0.5))
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2
      const x = near[0] + Math.cos(angle) * ring
      const z = near[1] + Math.sin(angle) * ring
      if (!collides(grid, x, z, radius) && accept(x, z)) return [x, z]
    }
  }
  return [near[0], near[1]]
}

function segmentsCross(ax: number, az: number, bx: number, bz: number, cx: number, cz: number, dx: number, dz: number): boolean {
  const det = (bx - ax) * (dz - cz) - (bz - az) * (dx - cx)
  if (det === 0) return false
  const t = ((cx - ax) * (dz - cz) - (cz - az) * (dx - cx)) / det
  const u = ((cx - ax) * (bz - az) - (cz - az) * (bx - ax)) / det
  return t > 0 && t < 1 && u >= 0 && u <= 1
}

/** Ningún muro se cruza entre `from` y `to`: desde ahí se ve. */
export function hasLineOfSight(grid: WallGrid, from: readonly [number, number], to: readonly [number, number]): boolean {
  const { cell, walls, buckets } = grid
  const seen = new Set<number>()
  const c0 = Math.floor(Math.min(from[0], to[0]) / cell)
  const c1 = Math.floor(Math.max(from[0], to[0]) / cell)
  const r0 = Math.floor(Math.min(from[1], to[1]) / cell)
  const r1 = Math.floor(Math.max(from[1], to[1]) / cell)
  for (let c = c0; c <= c1; c++) {
    for (let r = r0; r <= r1; r++) {
      for (const i of buckets.get(key(c, r)) ?? []) {
        if (seen.has(i)) continue
        seen.add(i)
        if (segmentsCross(from[0], from[1], to[0], to[1], walls[i], walls[i + 1], walls[i + 2], walls[i + 3])) return false
      }
    }
  }
  return true
}

/**
 * Hay paso libre de `from` a `to`, con `halfWidth` a cada lado: los muros tienen
 * espesor y se tocan en las esquinas, así que mirar por una rendija no cuenta.
 * Se deja sin revisar el último tramo (`skipEnd`): el tablero suele estar contra un muro.
 */
export function hasClearPath(
  grid: WallGrid,
  from: readonly [number, number],
  to: readonly [number, number],
  halfWidth: number,
  skipEnd = 0.6
): boolean {
  if (!hasLineOfSight(grid, from, to)) return false
  const length = Math.hypot(to[0] - from[0], to[1] - from[1])
  const usable = length - skipEnd
  for (let d = 0; d <= usable; d += 0.2) {
    const t = d / length
    if (collides(grid, from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t, halfWidth)) return false
  }
  return true
}

/**
 * Desde dónde mirar un tablero: a unos 2,5 m si se puede (de 1,5 a 8 m si no),
 * con espacio para pararse y paso libre hasta él (los cuartos eléctricos son chicos). Sin ninguno, null.
 */
export function findViewpoint(grid: WallGrid, target: readonly [number, number], clearance: number): [number, number] | null {
  // Primero a una distancia cómoda (se ve el tablero entero); si no cabe, más cerca o más lejos.
  for (const distance of [2.6, 3.2, 2, 3.8, 1.5, 4.6, 5.5, 6.5, 8]) {
    for (let i = 0; i < 24; i++) {
      const angle = (i / 24) * Math.PI * 2
      const x = target[0] + Math.cos(angle) * distance
      const z = target[1] + Math.sin(angle) * distance
      if (!collides(grid, x, z, clearance) && hasClearPath(grid, [x, z], target, 0.1, 0.8)) return [x, z]
    }
  }
  return null
}
