import {
  isBelowGround,
  levelTag,
  type BuildingIndex,
  type BuildingLayout,
  type BuildingLevel,
  type FloorPlan,
} from '@/features/dashboard/lib/building-layout'
import { floorIdOf, type ActiveDistribution } from '@/features/dashboard/lib/building-feeders'
import { WALL_OPTIONS, floorFootprint, parsePlanPath, planWalls } from './plan-geometry'

/**
 * La escena del Edificio 3D, sin three.js: los pisos apilados (losa y muros
 * sacados de sus planos), los tableros con medidor en su lugar y los
 * alimentadores conocidos entre ellos (los `parent` de los unifilares, saltando
 * los tableros sin medidor, como en la vista Edificio del Mapa de Red). Todo en
 * metros: x hacia la derecha del plano, z hacia abajo del plano, y hacia arriba.
 */

export interface SceneSettings {
  /** Metros por unidad de los planos (decímetros: 0.1). */
  metersPerUnit: number
  /** De piso a piso. */
  floorHeight: number
  slabThickness: number
  wallHeight: number
}

export const DEFAULT_SCENE_SETTINGS: SceneSettings = {
  metersPerUnit: 0.1,
  floorHeight: 3.2,
  slabThickness: 0.2,
  wallHeight: 2.6,
}

/** Gabinete de un tablero (ancho × alto × fondo), en metros. */
export const CABINET = { width: 0.6, height: 1.8, depth: 0.25 } as const

/** Los alimentadores corren bajo el techo, a esta distancia de la cara de abajo de la losa de arriba. */
const TRAY_GAP = 0.35
/** Separación de los tableros en los pisos sin plano (grilla esquemática). */
const GRID_STEP = 4
/** Dos tableros en el mismo lugar del plano se corren esto, para que no se monten. */
const SAME_SPOT = 0.3
const NUDGE = 0.75

function positive(value: number | undefined, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : fallback
}

/** Medidas del edificio: las de `model3d` en su `layout.json`; lo que falte, por defecto. */
export function sceneSettings(layout: Pick<BuildingLayout, 'model3d'>): SceneSettings {
  const custom = layout.model3d ?? {}
  return {
    metersPerUnit: positive(custom.metersPerUnit, DEFAULT_SCENE_SETTINGS.metersPerUnit),
    floorHeight: positive(custom.floorHeight, DEFAULT_SCENE_SETTINGS.floorHeight),
    slabThickness: positive(custom.slabThickness, DEFAULT_SCENE_SETTINGS.slabThickness),
    wallHeight: positive(custom.wallHeight, DEFAULT_SCENE_SETTINGS.wallHeight),
  }
}

export type Vec3 = [number, number, number]

/** Rectángulo en planta (metros): esquina de menor x y menor z, ancho en x y fondo en z. */
export interface SceneRect {
  x: number
  z: number
  w: number
  d: number
}

export interface SceneBounds {
  minX: number
  maxX: number
  minZ: number
  maxZ: number
}

export interface SceneFloor {
  id: string
  level: BuildingLevel
  /** Sigla corta (SS, P1… AZ). */
  tag: string
  /** "Azotea · piso 8" → "Azotea". */
  name: string
  /** De abajo hacia arriba: 0 = el nivel más bajo. */
  index: number
  /** Cara de arriba de la losa, en metros (0 = el primer piso sobre el terreno). */
  elevation: number
  belowGround: boolean
  /** Tiene plano de planta. Sin él, el piso es un rectángulo sin muros (esquemático). */
  hasPlan: boolean
  slab: SceneRect[]
  /** Muros: x1, z1, x2, z2 de cada uno, seguidos. */
  walls: Float32Array
  bounds: SceneBounds
  center: [number, number]
  /** Puntos del borde de la losa, en orden alrededor del centro. */
  edge: Array<[number, number]>
}

export interface BuildingShell {
  settings: SceneSettings
  /** De abajo hacia arriba. */
  floors: SceneFloor[]
  bounds: SceneBounds & { minY: number; maxY: number }
  /** Ningún piso tiene plano: todo el edificio es esquemático. */
  schematic: boolean
  /** Lo que se restó (en metros) para centrar el edificio en el origen. */
  origin: [number, number]
}

type PlanSource = ReadonlyMap<string, FloorPlan> | Readonly<Record<string, FloorPlan>>

function planOf(plans: PlanSource, id: string): FloorPlan | undefined {
  return plans instanceof Map ? plans.get(id) : (plans as Readonly<Record<string, FloorPlan>>)[id]
}

/** Cuántos tableros entran en la grilla de un piso sin plano: columnas y filas. */
export function gridShape(count: number): { cols: number; rows: number } {
  const cols = Math.max(1, Math.ceil(Math.sqrt(Math.max(1, count) * 1.6)))
  return { cols, rows: Math.max(1, Math.ceil(Math.max(1, count) / cols)) }
}

/**
 * Los pisos del edificio, apilados. Con plano: la losa es la huella de sus
 * muros y los muros se levantan; cada plano se corre según su `offset` para que
 * los pisos queden uno sobre otro. Sin plano: un rectángulo del tamaño de la
 * grilla que necesita el piso con más tableros (`schematicCount`).
 */
export function buildShell(
  layout: Pick<BuildingLayout, 'levels' | 'plans' | 'model3d'>,
  plans: PlanSource,
  schematicCount = 0
): BuildingShell {
  const settings = sceneSettings(layout)
  const mpu = settings.metersPerUnit
  const bottomUp = [...layout.levels].reverse()
  const groundIndex = bottomUp.findIndex((level) => !isBelowGround(level))
  const ground = groundIndex === -1 ? bottomUp.length : groundIndex

  interface Raw {
    level: BuildingLevel
    hasPlan: boolean
    slab: SceneRect[]
    walls: number[]
    edge: Array<[number, number]>
    center: [number, number]
    bounds: SceneBounds | null
  }

  const raws: Raw[] = bottomUp.map((level) => {
    const plan = planOf(plans, level.plan)
    const size = layout.plans[level.plan]
    if (!plan || !size) return { level, hasPlan: false, slab: [], walls: [], edge: [], center: [0, 0], bounds: null }
    const [ox, oy] = size.offset ?? [0, 0]
    const toX = (x: number) => (x + ox) * mpu
    const toZ = (y: number) => (y + oy) * mpu
    const parsed = parsePlanPath(plan.d)
    const walls = planWalls(parsed.segments, WALL_OPTIONS, parsed.subpathOf)
    const footprint = floorFootprint(walls, size)
    const flat: number[] = []
    for (const [x1, y1, x2, y2] of walls.walls) flat.push(toX(x1), toZ(y1), toX(x2), toZ(y2))
    return {
      level,
      hasPlan: true,
      slab: footprint.rects.map((rect) => ({ x: toX(rect.x), z: toZ(rect.y), w: rect.w * mpu, d: rect.h * mpu })),
      walls: flat,
      edge: footprint.edge.map(([x, y]) => [toX(x), toZ(y)]),
      center: [toX(footprint.center[0]), toZ(footprint.center[1])],
      bounds: {
        minX: toX(footprint.bounds.minX),
        maxX: toX(footprint.bounds.maxX),
        minZ: toZ(footprint.bounds.minY),
        maxZ: toZ(footprint.bounds.maxY),
      },
    }
  })

  // Pisos sin plano: un rectángulo centrado donde están los demás (o en el origen).
  const planned = raws.filter((raw) => raw.bounds != null)
  const union = planned.reduce<SceneBounds | null>(
    (acc, raw) =>
      acc
        ? {
            minX: Math.min(acc.minX, raw.bounds!.minX),
            maxX: Math.max(acc.maxX, raw.bounds!.maxX),
            minZ: Math.min(acc.minZ, raw.bounds!.minZ),
            maxZ: Math.max(acc.maxZ, raw.bounds!.maxZ),
          }
        : { ...raw.bounds! },
    null
  )
  const middle: [number, number] = union ? [(union.minX + union.maxX) / 2, (union.minZ + union.maxZ) / 2] : [0, 0]
  const { cols, rows } = gridShape(schematicCount)
  const width = Math.max(20, cols * GRID_STEP + 8)
  const depth = Math.max(14, rows * GRID_STEP + 8)
  for (const raw of raws) {
    if (raw.bounds) continue
    const minX = middle[0] - width / 2
    const minZ = middle[1] - depth / 2
    raw.slab = [{ x: minX, z: minZ, w: width, d: depth }]
    raw.bounds = { minX, maxX: minX + width, minZ, maxZ: minZ + depth }
    raw.center = [...middle]
    raw.edge = rectangleEdge(raw.bounds, 2)
  }

  // Todo centrado en el origen.
  const all = raws.map((raw) => raw.bounds!)
  const minX = Math.min(...all.map((b) => b.minX))
  const maxX = Math.max(...all.map((b) => b.maxX))
  const minZ = Math.min(...all.map((b) => b.minZ))
  const maxZ = Math.max(...all.map((b) => b.maxZ))
  const cx = (minX + maxX) / 2
  const cz = (minZ + maxZ) / 2

  const floors: SceneFloor[] = raws.map((raw, index) => {
    const walls = new Float32Array(raw.walls.length)
    for (let i = 0; i < raw.walls.length; i += 2) {
      walls[i] = raw.walls[i] - cx
      walls[i + 1] = raw.walls[i + 1] - cz
    }
    const b = raw.bounds!
    return {
      id: raw.level.id,
      level: raw.level,
      tag: levelTag(raw.level),
      name: raw.level.label.split(' · ')[0],
      index,
      elevation: (index - ground) * settings.floorHeight,
      belowGround: isBelowGround(raw.level),
      hasPlan: raw.hasPlan,
      slab: raw.slab.map((rect) => ({ ...rect, x: rect.x - cx, z: rect.z - cz })),
      walls,
      bounds: { minX: b.minX - cx, maxX: b.maxX - cx, minZ: b.minZ - cz, maxZ: b.maxZ - cz },
      center: [raw.center[0] - cx, raw.center[1] - cz],
      edge: raw.edge.map(([x, z]) => [x - cx, z - cz]),
    }
  })

  const lowest = floors[0]?.elevation ?? 0
  const highest = floors[floors.length - 1]?.elevation ?? 0
  return {
    settings,
    floors,
    bounds: {
      minX: minX - cx,
      maxX: maxX - cx,
      minZ: minZ - cz,
      maxZ: maxZ - cz,
      minY: lowest - settings.slabThickness,
      maxY: highest + settings.wallHeight,
    },
    schematic: planned.length === 0,
    origin: [cx, cz],
  }
}

/** Puntos del borde de un rectángulo, cada `step` metros, en orden. */
function rectangleEdge(b: SceneBounds, inset: number): Array<[number, number]> {
  const points: Array<[number, number]> = []
  const x0 = b.minX + inset
  const x1 = b.maxX - inset
  const z0 = b.minZ + inset
  const z1 = b.maxZ - inset
  for (let x = x0; x <= x1; x += 2) points.push([x, z1])
  for (let z = z1; z >= z0; z -= 2) points.push([x1, z])
  for (let x = x1; x >= x0; x -= 2) points.push([x, z0])
  for (let z = z0; z <= z1; z += 2) points.push([x0, z])
  return points
}

// ─── Tableros y alimentadores ───────────────────────────────────────────────

export interface ScenePanel {
  /** Clave del tablero en los planos (`buildingPanelKey`). */
  key: string
  /** Tablero de la plataforma que lo mide. */
  panelId: number
  /** Nombre en la plataforma. */
  name: string
  /** Código en los planos. */
  code: string
  floorId: string
  /** Base del gabinete, sobre la losa (metros). */
  position: Vec3
  /** No figura en el plano de su piso: va en el borde de la losa, en un lugar aproximado. */
  approximate: boolean
}

export interface SceneFeeder {
  /** Clave del tablero alimentado (cada uno tiene a lo más un alimentador). */
  id: string
  /** Tablero con medidor que alimenta (clave). */
  from: string
  /** Tablero con medidor alimentado (clave). */
  to: string
  /** Recorrido, del alimentado al que lo alimenta: sube a la bandeja, va por ella y baja. */
  points: Vec3[]
  /** Pasa por otro piso: baja o sube por un montante. */
  crossFloor: boolean
}

export interface BuildingScene extends BuildingShell {
  panels: ScenePanel[]
  feeders: SceneFeeder[]
  /** Tablero con medidor → el tablero con medidor que lo alimenta (de la escena). */
  feederOf: ReadonlyMap<string, string>
  panelsByKey: ReadonlyMap<string, ScenePanel>
  panelsById: ReadonlyMap<number, ScenePanel>
  floorsById: ReadonlyMap<string, SceneFloor>
}

/** Lo que usa la escena de un `BuildingIndex`. */
type SceneIndex = Pick<BuildingIndex, 'panels' | 'levels' | 'measured'>

/** Tableros con medidor de la distribución que tienen piso en los planos, por piso. */
export function panelsPerFloor(index: SceneIndex, distribution: Pick<ActiveDistribution, 'keys'>): Map<string, string[]> {
  const byFloor = new Map<string, string[]>()
  for (const key of distribution.keys) {
    const floorId = floorIdOf(index, key)
    if (floorId == null || !index.measured.has(key)) continue
    byFloor.set(floorId, [...(byFloor.get(floorId) ?? []), key])
  }
  return byFloor
}

/** El piso sin plano con más tableros: lo que tiene que caber en la grilla esquemática. */
export function schematicCount(
  layout: Pick<BuildingLayout, 'levels'>,
  plans: PlanSource,
  perFloor: ReadonlyMap<string, readonly string[]>
): number {
  let most = 0
  for (const level of layout.levels) {
    if (planOf(plans, level.plan)) continue
    most = Math.max(most, perFloor.get(level.id)?.length ?? 0)
  }
  return most
}

/**
 * Los tableros con medidor en su lugar y los alimentadores entre ellos. Con
 * posición en el plano, ahí; sin ella, repartidos por el borde de su losa (y
 * marcados como aproximados); en los pisos sin plano, en una grilla. Los que no
 * tienen piso en los planos no van en la escena (la página los lista aparte).
 */
export function buildScene(
  shell: BuildingShell,
  layout: Pick<BuildingLayout, 'plans' | 'levels'>,
  index: SceneIndex,
  distribution: Pick<ActiveDistribution, 'keys' | 'feederOf'>
): BuildingScene {
  const { settings } = shell
  const floorsById = new Map(shell.floors.map((floor) => [floor.id, floor]))
  const levelPlan = new Map(layout.levels.map((level) => [level.id, level.plan]))
  const perFloor = panelsPerFloor(index, distribution)
  const panels: ScenePanel[] = []

  for (const floor of shell.floors) {
    const keys = perFloor.get(floor.id) ?? []
    const plan = layout.plans[levelPlan.get(floor.id) ?? '']
    const taken: Array<[number, number]> = []
    const place = (x: number, z: number): [number, number] => {
      let px = x
      while (taken.some(([tx, tz]) => Math.abs(tx - px) < SAME_SPOT && Math.abs(tz - z) < SAME_SPOT)) px += NUDGE
      taken.push([px, z])
      return [px, z]
    }

    if (!floor.hasPlan) {
      const { cols } = gridShape(keys.length)
      const rows = Math.ceil(keys.length / cols)
      keys.forEach((key, i) => {
        const col = i % cols
        const row = Math.floor(i / cols)
        const x = floor.center[0] + (col - (cols - 1) / 2) * GRID_STEP
        const z = floor.center[1] + (row - (rows - 1) / 2) * GRID_STEP
        panels.push(scenePanel(index, key, floor, place(x, z), false))
      })
      continue
    }

    const toWorld = worldOfPlan(shell, plan?.offset ?? [0, 0])
    const loose = keys.filter((key) => !index.panels.get(key)?.pos)
    for (const key of keys) {
      const pos = index.panels.get(key)?.pos
      if (pos) panels.push(scenePanel(index, key, floor, place(...toWorld(pos)), false))
    }
    // Sin posición en el plano: repartidos por el borde de la losa, a la vista.
    loose.forEach((key, i) => {
      const spot = floor.edge.length > 0 ? floor.edge[Math.floor(((i + 0.5) * floor.edge.length) / loose.length)] : floor.center
      panels.push(scenePanel(index, key, floor, place(spot[0], spot[1]), true))
    })
  }

  const panelsByKey = new Map(panels.map((panel) => [panel.key, panel]))
  const feederOf = new Map<string, string>()
  const feeders: SceneFeeder[] = []
  for (const panel of panels) {
    const from = distribution.feederOf.get(panel.key)
    const feeder = from != null ? panelsByKey.get(from) : undefined
    if (!feeder) continue
    feederOf.set(panel.key, feeder.key)
    feeders.push(routeFeeder(feeder, panel, floorsById, settings))
  }

  return {
    ...shell,
    panels,
    feeders,
    feederOf,
    panelsByKey,
    panelsById: new Map(panels.map((panel) => [panel.panelId, panel])),
    floorsById,
  }
}

/** Del plano de un piso (sus unidades, desde su esquina) al mundo, como lo hace `buildShell`. */
function worldOfPlan(shell: BuildingShell, offset: [number, number]) {
  const mpu = shell.settings.metersPerUnit
  const [cx, cz] = shell.origin
  return ([x, y]: [number, number]): [number, number] => [(x + offset[0]) * mpu - cx, (y + offset[1]) * mpu - cz]
}

function scenePanel(index: SceneIndex, key: string, floor: SceneFloor, [x, z]: [number, number], approximate: boolean): ScenePanel {
  const network = index.measured.get(key)!
  return {
    key,
    panelId: network.id,
    name: network.name,
    code: index.panels.get(key)?.code ?? key,
    floorId: floor.id,
    position: [x, floor.elevation, z],
    approximate,
  }
}

/**
 * Recorrido de un alimentador: del tablero alimentado sube a la bandeja; si el
 * que lo alimenta está en otro piso, sigue por un montante (en el lugar del
 * alimentado) hasta la bandeja de ese piso; va por la bandeja (primero en x,
 * después en z) y baja al tablero que lo alimenta.
 */
export function routeFeeder(
  from: Pick<ScenePanel, 'key' | 'position' | 'floorId'>,
  to: Pick<ScenePanel, 'key' | 'position' | 'floorId'>,
  floorsById: ReadonlyMap<string, Pick<SceneFloor, 'elevation'>>,
  settings: Pick<SceneSettings, 'floorHeight' | 'slabThickness'>
): SceneFeeder {
  // La bandeja del piso del que alimenta: en el mismo piso no hay montante; en otro, el tramo
  // vertical (en el lugar del alimentado) llega hasta ella.
  const tray = (floorsById.get(from.floorId)?.elevation ?? 0) + settings.floorHeight - settings.slabThickness - TRAY_GAP
  const [tx, ty, tz] = to.position
  const [fx, fy, fz] = from.position
  const top = CABINET.height
  const points = dedupe([
    [tx, ty + top, tz],
    [tx, tray, tz],
    [fx, tray, tz],
    [fx, tray, fz],
    [fx, fy + top, fz],
  ])
  return { id: to.key, from: from.key, to: to.key, points, crossFloor: to.floorId !== from.floorId }
}

function dedupe(points: Vec3[]): Vec3[] {
  const out: Vec3[] = []
  for (const point of points) {
    const last = out[out.length - 1]
    if (last && Math.hypot(point[0] - last[0], point[1] - last[1], point[2] - last[2]) < 1e-6) continue
    out.push(point)
  }
  return out
}

// ─── Rutas de la energía ────────────────────────────────────────────────────

/**
 * De dónde le llega la energía a un tablero, entre los tableros con medidor: del
 * primero de su rama (el que recibe de la acometida, o del que no se sabe de
 * dónde viene) hasta él.
 */
export function upstreamRoute(feederOf: ReadonlyMap<string, string>, key: string): string[] {
  const route = [key]
  let up = feederOf.get(key)
  while (up != null && !route.includes(up)) {
    route.unshift(up)
    up = feederOf.get(up)
  }
  return route
}

/** Los tableros con medidor que reciben energía de este (directa o indirectamente). */
export function downstreamKeys(feederOf: ReadonlyMap<string, string>, key: string): Set<string> {
  const children = new Map<string, string[]>()
  for (const [child, parent] of feederOf) children.set(parent, [...(children.get(parent) ?? []), child])
  const out = new Set<string>()
  const queue = [...(children.get(key) ?? [])]
  while (queue.length > 0) {
    const next = queue.shift()!
    if (out.has(next) || next === key) continue
    out.add(next)
    queue.push(...(children.get(next) ?? []))
  }
  return out
}
