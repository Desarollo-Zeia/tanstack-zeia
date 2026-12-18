import { CABINET, downstreamKeys, upstreamRoute, type BuildingScene, type SceneFloor, type ScenePanel, type Vec3 } from './building-scene'

/**
 * Qué se ve y desde dónde en el Edificio 3D: el estado de cada piso, la ruta de
 * la energía de lo elegido y los encuadres de la cámara. Sin three.js.
 */

/**
 * - `normal`: todos los pisos a la vista, translúcidos (se ve a través del edificio).
 * - `active`: el piso de lo elegido, más marcado.
 * - `focus`: el piso aislado, macizo.
 * - `ghost`: apenas insinuado (abajo del aislado, o arriba de lo elegido, para que no lo tape).
 * - `hidden`: los de arriba del aislado no se dibujan.
 */
export type FloorState = 'normal' | 'active' | 'focus' | 'ghost' | 'hidden'

export function floorStateOf(
  floor: Pick<SceneFloor, 'index'>,
  isolated: Pick<SceneFloor, 'index'> | null,
  selectedFloor: Pick<SceneFloor, 'index'> | null = null
): FloorState {
  if (isolated) {
    if (floor.index === isolated.index) return 'focus'
    return floor.index < isolated.index ? 'ghost' : 'hidden'
  }
  if (selectedFloor) {
    if (floor.index === selectedFloor.index) return 'active'
    if (floor.index > selectedFloor.index) return 'ghost'
  }
  return 'normal'
}

export interface RouteHighlight {
  /** Tableros de la ruta, del primero de la rama al elegido. */
  route: string[]
  /** Alimentadores (por el tablero que alimentan) por los que le llega la energía. */
  upstream: Set<string>
  /** Alimentadores de lo que cuelga de él. */
  downstream: Set<string>
}

const NO_ROUTE: RouteHighlight = { route: [], upstream: new Set(), downstream: new Set() }

/**
 * La energía de lo elegido: de dónde le llega (aguas arriba, hasta el primer
 * tablero con medidor de su rama) y a quién se la pasa (aguas abajo).
 */
export function routeHighlight(scene: Pick<BuildingScene, 'feederOf'>, key: string | null): RouteHighlight {
  if (key == null) return NO_ROUTE
  const route = upstreamRoute(scene.feederOf, key)
  const below = downstreamKeys(scene.feederOf, key)
  return { route, upstream: new Set(route.slice(1)), downstream: below }
}

/** Encuadre: adónde mira la cámara y a qué distancia. */
export interface Framing {
  target: Vec3
  distance: number
}

/** Todo el edificio a la vista. */
export function frameBuilding(scene: Pick<BuildingScene, 'bounds'>): Framing {
  const { minX, maxX, minZ, maxZ, minY, maxY } = scene.bounds
  const size = Math.max(maxX - minX, maxZ - minZ, (maxY - minY) * 1.6, 12)
  return { target: [(minX + maxX) / 2, minY + (maxY - minY) * 0.35, (minZ + maxZ) / 2], distance: size * 1.45 }
}

/** Un piso entero, de cerca. */
export function frameFloor(floor: Pick<SceneFloor, 'bounds' | 'elevation'>): Framing {
  const { minX, maxX, minZ, maxZ } = floor.bounds
  const size = Math.max(maxX - minX, maxZ - minZ, 10)
  return { target: [(minX + maxX) / 2, floor.elevation + 1, (minZ + maxZ) / 2], distance: size * 0.95 }
}

/** Un tablero, para verlo de cerca sin perder el piso. */
export function framePanel(panel: Pick<ScenePanel, 'position'>): Framing {
  const [x, y, z] = panel.position
  return { target: [x, y + CABINET.height / 2, z], distance: 45 }
}

/** Dirección por defecto de la cámara: desde adelante a la izquierda y desde arriba (como el isométrico). */
export const VIEW_DIRECTION: Vec3 = normalize([-0.55, 0.62, 0.78])

export function normalize([x, y, z]: Vec3): Vec3 {
  const length = Math.hypot(x, y, z) || 1
  return [x / length, y / length, z / length]
}

/** Dónde queda la cámara para un encuadre, mirando en `direction` (de la cámara hacia el objetivo, invertida). */
export function cameraPosition(framing: Framing, direction: Vec3 = VIEW_DIRECTION): Vec3 {
  const [dx, dy, dz] = normalize(direction)
  const [tx, ty, tz] = framing.target
  return [tx + dx * framing.distance, ty + dy * framing.distance, tz + dz * framing.distance]
}

// ─── Recorrido a pie ────────────────────────────────────────────────────────

/** Altura de los ojos sobre la losa. */
export const EYE_HEIGHT = 1.6
/** Radio de la persona, en planta (para el choque con los muros). */
export const WALKER_RADIUS = 0.28

export interface WalkSpot {
  x: number
  z: number
  /** Hacia dónde mira (rad): 0 = hacia −z (arriba del plano). */
  yaw: number
}

/** Ángulo para mirar desde (x, z) hacia (tx, tz). */
export function yawTowards(x: number, z: number, tx: number, tz: number): number {
  return Math.atan2(-(tx - x), -(tz - z))
}

/**
 * Dónde empieza el recorrido en un piso: frente al tablero elegido (a 3 m, del
 * lado del centro del piso) mirándolo; sin tablero, en el centro del piso
 * mirando al tablero más cercano.
 */
export function walkStart(floor: Pick<SceneFloor, 'center'>, panels: ReadonlyArray<Pick<ScenePanel, 'position'>>, selected: Pick<ScenePanel, 'position'> | null): WalkSpot {
  const [cx, cz] = floor.center
  if (selected) {
    const [px, , pz] = selected.position
    const dx = cx - px
    const dz = cz - pz
    const length = Math.hypot(dx, dz) || 1
    const x = px + (dx / length) * 3
    const z = pz + (dz / length) * 3
    return { x, z, yaw: yawTowards(x, z, px, pz) }
  }
  let nearest: Pick<ScenePanel, 'position'> | null = null
  for (const panel of panels) {
    if (!nearest || Math.hypot(panel.position[0] - cx, panel.position[2] - cz) < Math.hypot(nearest.position[0] - cx, nearest.position[2] - cz)) {
      nearest = panel
    }
  }
  return { x: cx, z: cz, yaw: nearest ? yawTowards(cx, cz, nearest.position[0], nearest.position[2]) : 0 }
}

/** El piso de arriba (+1) o de abajo (−1) de uno, si existe. */
export function neighborFloor(floors: readonly SceneFloor[], floorId: string, step: 1 | -1): SceneFloor | null {
  const index = floors.findIndex((floor) => floor.id === floorId)
  if (index === -1) return null
  return floors[index + step] ?? null
}
