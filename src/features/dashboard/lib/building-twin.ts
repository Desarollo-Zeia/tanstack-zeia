import {
  boxCorners,
  cylinder,
  fitProjection,
  iso,
  lineOnTop,
  pathOf,
  planOutline,
  rise,
  screenRise,
  segment,
  slabOf,
  type Flat,
  type Plan,
  type Point3,
  type Projection,
  type SolidPaths,
} from './iso-kit'

/**
 * Geometría del gemelo del edificio: una losa por piso, apiladas en
 * isométrico, con sus tableros con medidor contra la pared del fondo y el montante
 * en la esquina, que baja hasta la acometida. Las proporciones (planta 92 × 60,
 * 19 entre losas) siguen al gemelo de zeia-copilot-hackcis-2026 (licencia MIT,
 * ver `iso-kit.ts`). Todo en unidades del viewBox; el componente solo dibuja.
 */

export type StoreyKind = 'basement' | 'storey' | 'roof'

export interface TwinStoreyInput {
  id: string
  kind: StoreyKind
  /** Tableros a dibujar en el piso, en orden. */
  cabinets: ReadonlyArray<{ key: string; measured: boolean }>
}

export interface TwinCabinet {
  key: string
  measured: boolean
  solid: SolidPaths
  /** Luz del frente: encendida en los que tienen medidor. */
  led: Flat
  door: string
}

export interface TwinStorey {
  id: string
  kind: StoreyKind
  /** De abajo hacia arriba: 0 = el sótano más profundo. */
  index: number
  slab: SolidPaths
  /** Tapa de la losa: ahí va el color del consumo. */
  deck: string
  backWall: SolidPaths
  sideWall: SolidPaths
  frontParapet: SolidPaths | null
  sideParapet: SolidPaths | null
  mullions: string[]
  hatch: string[]
  riser: SolidPaths
  /** Tramo del montante de este piso hasta la losa de arriba. */
  riserFlow: string
  /** Del montante a la fila de tableros. */
  tap: string
  cabinets: TwinCabinet[]
  /** Tableros que no entran en la fila. */
  overflow: number
  /** Dónde va el «+N» de los que no entran. */
  overflowAt: Flat
  /** Ancla del rótulo, en la esquina de adelante a la izquierda. */
  tag: Flat
}

export interface TwinGround {
  pad: SolidPaths
  /** Plano del terreno (z = 0). */
  plane: string
  rim: string
  ticks: string[]
  spine: string
  transformer: SolidPaths
  fins: string[]
  /** De la acometida al montante. */
  feed: string
}

export interface TwinModel {
  width: number
  height: number
  /** De abajo hacia arriba. */
  storeys: TwinStorey[]
  ground: TwinGround
  /** Índice del primer piso sobre el terreno: ahí entra la acometida. */
  groundIndex: number
  /** Cuánto suben en pantalla los pisos de arriba al abrir uno. */
  lift: number
}

const W = 92
const D = 60
const STOREY = 19
const SLAB = 2.4
const WALL = 11
const GAP = 13
const RISER: [number, number] = [7, 7]
const VIEW_W = 600
const CABINET_W = 7.5
const CABINET_STEP = CABINET_W + 3.2
/** Tableros por piso antes de resumir el resto como «+N». */
export const MAX_CABINETS = 7

export function buildTwin(storeys: readonly TwinStoreyInput[]): TwinModel {
  const count = storeys.length
  const basements = storeys.filter((storey) => storey.kind === 'basement').length
  const height = Math.round(Math.min(860, 330 + count * 52))
  const bottom = -basements * STOREY - 6
  const top = (count - basements) * STOREY + GAP + 12
  const bounds: Point3[] = [
    ...boxCorners({ x: -32, y: -6, w: W + 38, d: D + 12, r: 0 }, bottom, top),
    [0, D + 46, 0],
    [0, D + 46, top - STOREY],
  ]
  const P: Projection = fitProjection(bounds, VIEW_W, height, { pad: 10, azimuth: 45, elevation: 26 })

  const built = storeys.map((storey, index): TwinStorey => {
    const roof = storey.kind === 'roof'
    const z = (index - basements) * STOREY
    const floorTop = z + SLAB
    const plan: Plan = { x: 0, y: 0, w: W, d: D, r: 2 }
    const shown = storey.cabinets.length > MAX_CABINETS ? storey.cabinets.slice(0, MAX_CABINETS - 1) : storey.cabinets
    const cabinets = shown.map((cabinet, slot): TwinCabinet => {
      const x = 16 + slot * CABINET_STEP
      return {
        key: cabinet.key,
        measured: cabinet.measured,
        solid: slabOf({ x, y: 2.2, w: CABINET_W, d: 4.6, r: 0.6 }, floorTop, 7, P, 4, 0.2),
        led: iso([x + CABINET_W / 2, 6.9, floorTop + 5.2], P),
        door: segment([x + CABINET_W / 2, 6.85, floorTop + 0.8], [x + CABINET_W / 2, 6.85, floorTop + 6.4], P),
      }
    })
    return {
      id: storey.id,
      kind: storey.kind,
      index,
      slab: slabOf(plan, z, SLAB, P, 6, 0.4),
      deck: planOutline(plan, floorTop, P, 6),
      backWall: roof
        ? slabOf({ x: 0, y: 0, w: W, d: 1.4, r: 0 }, floorTop, 2.6, P, 2)
        : slabOf({ x: 0, y: 0, w: W, d: 1.6, r: 0 }, floorTop, WALL, P, 2),
      sideWall: roof
        ? slabOf({ x: 0, y: 0, w: 1.4, d: D, r: 0 }, floorTop, 2.6, P, 2)
        : slabOf({ x: 0, y: 0, w: 1.6, d: D, r: 0 }, floorTop, WALL, P, 2),
      frontParapet: roof ? slabOf({ x: 0, y: D - 1.4, w: W, d: 1.4, r: 0 }, floorTop, 2.6, P, 2) : null,
      sideParapet: roof ? slabOf({ x: W - 1.4, y: 0, w: 1.4, d: D - 1.4, r: 0 }, floorTop, 2.6, P, 2) : null,
      mullions: roof
        ? []
        : [
            ...Array.from({ length: 9 }, (_, step) => {
              const x = 10 + step * ((W - 20) / 8)
              return segment([x, 1.6, floorTop + 1.4], [x, 1.6, floorTop + WALL - 1.2], P)
            }),
            ...Array.from({ length: 6 }, (_, step) => {
              const y = 9 + step * ((D - 18) / 5)
              return segment([1.6, y, floorTop + 1.4], [1.6, y, floorTop + WALL - 1.2], P)
            }),
          ],
      hatch:
        storey.kind === 'basement'
          ? Array.from({ length: 12 }, (_, step) => {
              const x = 4 + step * 8.4
              return segment([x, D, z + 0.2], [x + 2.4, D, z + SLAB - 0.2], P)
            })
          : [],
      riser: roof ? cylinder(RISER[0], RISER[1], 1.6, floorTop, 3, P, 16) : cylinder(RISER[0], RISER[1], 1.6, floorTop, STOREY - SLAB, P, 16),
      riserFlow: rise(RISER, floorTop, roof ? floorTop + 3 : z + STOREY, P),
      tap: cabinets.length
        ? pathOf([iso([RISER[0], RISER[1], floorTop + 5], P), iso([RISER[0], 4.5, floorTop + 5], P), iso([16, 4.5, floorTop + 5], P)])
        : '',
      cabinets,
      overflow: storey.cabinets.length - shown.length,
      overflowAt: iso([16 + shown.length * CABINET_STEP + 1, 4.6, floorTop + 3], P),
      tag: iso([0, D, z + SLAB / 2], P),
    }
  })

  const groundZ = -basements * STOREY - 5
  const ground: TwinGround = {
    pad: slabOf({ x: -8, y: -8, w: W + 16, d: D + 16, r: 4 }, groundZ, 3, P, 8, 0.6),
    plane: pathOf(
      [
        [-22, -22],
        [W + 22, -22],
        [W + 22, D + 22],
        [-22, D + 22],
      ].map(([x, y]) => iso([x, y, 0], P)),
      true
    ),
    rim: planOutline({ x: -22, y: -22, w: W + 44, d: D + 44, r: 0 }, 0, P, 2),
    ticks: Array.from({ length: 19 }, (_, step) => {
      const x = -22 + step * ((W + 44) / 18)
      return lineOnTop([x, D + 22], [x, D + 22 - (step % 3 === 0 ? 4 : 2)], 0, P)
    }),
    spine: rise(RISER, groundZ + 3, (count - basements) * STOREY, P),
    transformer: slabOf({ x: -30, y: D - 30, w: 16, d: 14, r: 1.2 }, 0, 11, P, 4, 0.4),
    fins: Array.from({ length: 5 }, (_, step) => segment([-30 + 2.5 + step * 2.8, D - 16, 1.5], [-30 + 2.5 + step * 2.8, D - 16, 9.5], P)),
    feed: pathOf([iso([-14, D - 23, 6], P), iso([-4, D - 23, 6], P), iso([-4, RISER[1], 6], P), iso([RISER[0], RISER[1], 6], P)]),
  }

  return { width: VIEW_W, height, storeys: built, ground, groundIndex: basements, lift: screenRise(GAP, P) }
}

/**
 * Pisos por los que pasa la energía del piso enfocado, por el montante: de la
 * acometida (si alguno de sus tableros no cuelga de otro dibujado) y de los
 * pisos con los que se conecta según los unifilares. Devuelve los índices del
 * tramo [desde, hasta] (de abajo hacia arriba); el montante del piso k va de k a k + 1.
 */
export function riserSpan(focus: number, groundIndex: number, fedFromSede: boolean, linked: readonly number[]): [number, number] {
  let low = focus
  let high = focus
  if (fedFromSede) {
    low = Math.min(low, groundIndex)
    high = Math.max(high, groundIndex)
  }
  for (const index of linked) {
    low = Math.min(low, index)
    high = Math.max(high, index)
  }
  return [low, high]
}

/** De lo que menos consume a lo que más: del celeste claro de la marca al celeste pleno. */
export function heatAlpha(share: number): number {
  const t = Math.min(1, Math.max(0, Number.isFinite(share) ? share : 0))
  return 0.06 + t * 0.32
}
