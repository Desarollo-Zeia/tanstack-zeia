/**
 * Geometría de los planos de planta para el Edificio 3D. El `d` de cada plano
 * (muros simplificados, `data/buildings/<edificio>/plans/<plano>.json`) pasa a
 * segmentos, a muros para levantar y a la huella del piso (dónde va la losa).
 * Todo en unidades del plano (decímetros) y sin three.js: se prueba con los
 * planos reales.
 */

/** Tramo recto del plano: [x1, y1, x2, y2], en unidades del plano. */
export type Segment = readonly [number, number, number, number]

export interface ParsedPlanPath {
  segments: Segment[]
  /** A qué trazo (cada M empieza uno) pertenece cada segmento. */
  subpathOf: number[]
  /** Comandos que no se leen (curvas, arcos). Los planos cargados solo usan M y l. */
  unsupported: string[]
}

const COMMAND = /([A-Za-z])([^A-Za-z]*)/g
const NUMBER = /-?(?:\d+\.?\d*|\.\d+)/g

/**
 * Lee el `d` de un path SVG hecho de rectas (M, L, H, V y Z, absolutos o
 * relativos). Los planos se simplificaron a muros: no traen curvas.
 */
export function parsePlanPath(d: string): ParsedPlanPath {
  const segments: Segment[] = []
  const subpathOf: number[] = []
  const unsupported = new Set<string>()
  let x = 0
  let y = 0
  let startX = 0
  let startY = 0
  let subpath = -1
  const lineTo = (nx: number, ny: number) => {
    if (nx !== x || ny !== y) {
      segments.push([x, y, nx, ny])
      subpathOf.push(Math.max(0, subpath))
    }
    x = nx
    y = ny
  }

  for (const [, command, args] of d.matchAll(COMMAND)) {
    const n = (args.match(NUMBER) ?? []).map(Number)
    const relative = command !== command.toUpperCase()
    switch (command.toUpperCase()) {
      case 'M':
        for (let i = 0; i + 1 < n.length; i += 2) {
          const nx = relative ? x + n[i] : n[i]
          const ny = relative ? y + n[i + 1] : n[i + 1]
          if (i === 0) {
            x = nx
            y = ny
            startX = nx
            startY = ny
            subpath++
          } else {
            // Los pares que siguen a un M son rectas.
            lineTo(nx, ny)
          }
        }
        break
      case 'L':
        for (let i = 0; i + 1 < n.length; i += 2) lineTo(relative ? x + n[i] : n[i], relative ? y + n[i + 1] : n[i + 1])
        break
      case 'H':
        for (const value of n) lineTo(relative ? x + value : value, y)
        break
      case 'V':
        for (const value of n) lineTo(x, relative ? y + value : value)
        break
      case 'Z':
        lineTo(startX, startY)
        break
      default:
        unsupported.add(command)
    }
  }
  return { segments, subpathOf, unsupported: [...unsupported] }
}

export function segmentLength([x1, y1, x2, y2]: Segment): number {
  return Math.hypot(x2 - x1, y2 - y1)
}

function isDiagonal(segment: Segment): boolean {
  const [x1, y1, x2, y2] = segment
  const length = segmentLength(segment)
  return Math.abs(x2 - x1) > 0.05 * length && Math.abs(y2 - y1) > 0.05 * length
}

function crosses(a: Segment, b: Segment): boolean {
  const [x1, y1, x2, y2] = a
  const [x3, y3, x4, y4] = b
  const det = (x2 - x1) * (y4 - y3) - (y2 - y1) * (x4 - x3)
  if (det === 0) return false
  const t = ((x3 - x1) * (y4 - y3) - (y3 - y1) * (x4 - x3)) / det
  const u = ((x3 - x1) * (y2 - y1) - (y3 - y1) * (x2 - x1)) / det
  return t > 0.05 && t < 0.95 && u > 0.05 && u < 0.95
}

export interface PlanRect {
  x: number
  y: number
  w: number
  h: number
}

export interface PlanWalls {
  /** Los muros que se levantan. */
  walls: Segment[]
  /**
   * Vacíos del plano: cada X (dos diagonales largas que se cruzan) marca un
   * hueco sin losa (ductos, escaleras, dobles alturas). Su rectángulo.
   */
  voids: PlanRect[]
}

export interface WallOptions {
  /** Trazos más cortos no son muros (arcos de puertas, símbolos). Unidades del plano. */
  minLength: number
  /** Diagonales más largas que esto, si se cruzan con otra, son la X de un vacío. */
  voidDiagonal: number
  /**
   * Un trazo de 3 o más segmentos, todos más cortos que esto y la mitad o más en
   * diagonal, es el arco de una puerta (o un símbolo): no es muro y no tapa el paso.
   */
  arcSegment: number
}

/** En decímetros: menos de 30 cm no es un muro; una X de más de 4 m marca un vacío; los arcos de puerta van en tramos de menos de 80 cm. */
export const WALL_OPTIONS: WallOptions = { minLength: 3, voidDiagonal: 40, arcSegment: 8 }

/** Trazos que son arcos de puertas: varios segmentos cortos, casi todos en diagonal. */
function arcSubpaths(segments: readonly Segment[], subpathOf: readonly number[], maxSegment: number): Set<number> {
  const groups = new Map<number, Segment[]>()
  segments.forEach((segment, i) => {
    const id = subpathOf[i]
    const group = groups.get(id)
    if (group) group.push(segment)
    else groups.set(id, [segment])
  })
  const arcs = new Set<number>()
  for (const [id, group] of groups) {
    if (group.length < 3 || group.some((segment) => segmentLength(segment) >= maxSegment)) continue
    if (group.filter(isDiagonal).length * 2 >= group.length) arcs.add(id)
  }
  return arcs
}

/**
 * Qué se levanta como muro y qué marca un vacío, de los segmentos de un plano.
 * Con `subpathOf` (de `parsePlanPath`) también se quitan los arcos de las puertas.
 */
export function planWalls(segments: readonly Segment[], options: WallOptions = WALL_OPTIONS, subpathOf?: readonly number[]): PlanWalls {
  const arcs = subpathOf ? arcSubpaths(segments, subpathOf, options.arcSegment) : new Set<number>()
  const long = segments.filter((s, i) => segmentLength(s) >= options.minLength && !(subpathOf && arcs.has(subpathOf[i])))
  const diagonals = long.filter((s) => isDiagonal(s) && segmentLength(s) > options.voidDiagonal)
  const marks = new Set<Segment>()
  const voids: PlanRect[] = []
  for (let i = 0; i < diagonals.length; i++) {
    for (let j = i + 1; j < diagonals.length; j++) {
      const a = diagonals[i]
      const b = diagonals[j]
      if (!crosses(a, b)) continue
      marks.add(a)
      marks.add(b)
      const xs = [a[0], a[2], b[0], b[2]]
      const ys = [a[1], a[3], b[1], b[3]]
      const x = Math.min(...xs)
      const y = Math.min(...ys)
      voids.push({ x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y })
    }
  }
  return { walls: long.filter((s) => !marks.has(s)), voids }
}

// ─── Huella del piso (losa) ─────────────────────────────────────────────────

export interface Footprint {
  /** Lado de cada celda, en unidades del plano. */
  cell: number
  cols: number
  rows: number
  /** Celdas de margen alrededor del plano (para inundar desde afuera). */
  pad: number
  /** Celda (c, r) con losa: cubre x ∈ [(c − pad)·cell, (c − pad + 1)·cell), igual en y. */
  inside: Uint8Array
  /** La huella en rectángulos (filas de celdas unidas), en unidades del plano. */
  rects: PlanRect[]
  /** Centros de las celdas del borde, en orden alrededor del centro de la huella. */
  edge: Array<[number, number]>
  /** Centro de la huella (promedio de sus celdas). */
  center: [number, number]
  bounds: { minX: number; minY: number; maxX: number; maxY: number }
}

export interface FootprintOptions {
  /** Lado de la celda, en unidades del plano (10 = 1 m). */
  cell: number
  /** Huecos de la fachada que se cierran (puertas, ingresos), en celdas. */
  closeGaps: number
  /** Islas más chicas que esto (en celdas) son marcas sueltas, no losa. */
  minIsland: number
}

export const FOOTPRINT_OPTIONS: FootprintOptions = { cell: 10, closeGaps: 1, minIsland: 20 }

/**
 * Dónde va la losa de un piso: lo encerrado por sus muros. Se marca cada celda
 * por la que pasa un muro, se cierran los huecos chicos de la fachada, se
 * inunda desde afuera y queda adentro lo que el agua no alcanzó (sin los vacíos
 * marcados con X ni las islas sueltas).
 */
export function floorFootprint(
  walls: PlanWalls,
  size: { w: number; h: number },
  options: FootprintOptions = FOOTPRINT_OPTIONS
): Footprint {
  const { cell } = options
  // Margen: el engrosado de los muros del borde del plano no debe tocar el borde de la grilla.
  const pad = options.closeGaps + 2
  const cols = Math.ceil(size.w / cell) + 2 * pad + 1
  const rows = Math.ceil(size.h / cell) + 2 * pad + 1
  const at = (c: number, r: number) => r * cols + c
  const colOf = (x: number) => Math.min(cols - 1, Math.max(0, Math.floor(x / cell) + pad))
  const rowOf = (y: number) => Math.min(rows - 1, Math.max(0, Math.floor(y / cell) + pad))

  // 1. Celdas con muro.
  const wall = new Uint8Array(cols * rows)
  for (const segment of walls.walls) {
    const [x1, y1, x2, y2] = segment
    const steps = Math.max(1, Math.ceil(segmentLength(segment) / (cell / 2)))
    for (let i = 0; i <= steps; i++) {
      const t = i / steps
      wall[at(colOf(x1 + (x2 - x1) * t), rowOf(y1 + (y2 - y1) * t))] = 1
    }
  }

  // 2. Se engrosan los muros para cerrar los huecos chicos de la fachada.
  const closed = dilate(wall, cols, rows, options.closeGaps)

  // 3. Lo que se alcanza desde el borde sin cruzar muros está afuera.
  const outside = new Uint8Array(cols * rows)
  const queue: number[] = []
  const visit = (c: number, r: number) => {
    if (c < 0 || r < 0 || c >= cols || r >= rows) return
    const i = at(c, r)
    if (outside[i] || closed[i]) return
    outside[i] = 1
    queue.push(i)
  }
  for (let c = 0; c < cols; c++) {
    visit(c, 0)
    visit(c, rows - 1)
  }
  for (let r = 0; r < rows; r++) {
    visit(0, r)
    visit(cols - 1, r)
  }
  while (queue.length > 0) {
    const i = queue.pop()!
    const c = i % cols
    const r = (i - c) / cols
    visit(c + 1, r)
    visit(c - 1, r)
    visit(c, r + 1)
    visit(c, r - 1)
  }

  // 4. Adentro: lo que no quedó afuera, sin el engrosado que sobresale de la fachada.
  const inside = new Uint8Array(cols * rows)
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const i = at(c, r)
      if (outside[i]) continue
      const touchesOutside =
        (c > 0 && outside[i - 1]) || (c < cols - 1 && outside[i + 1]) || (r > 0 && outside[i - cols]) || (r < rows - 1 && outside[i + cols])
      if (!touchesOutside || wall[i]) inside[i] = 1
    }
  }

  // 5. Los vacíos marcados con X no llevan losa.
  for (const hole of walls.voids) {
    for (let r = rowOf(hole.y); r <= rowOf(hole.y + hole.h); r++) {
      for (let c = colOf(hole.x); c <= colOf(hole.x + hole.w); c++) {
        const cx = (c - pad + 0.5) * cell
        const cy = (r - pad + 0.5) * cell
        if (cx > hole.x && cx < hole.x + hole.w && cy > hole.y && cy < hole.y + hole.h) inside[at(c, r)] = 0
      }
    }
  }

  // 6. Sin islas sueltas (una marca fuera del edificio), salvo que no haya otra cosa.
  removeIslands(inside, cols, options.minIsland)

  return describeFootprint(inside, cols, rows, cell, pad)
}

function dilate(source: Uint8Array, cols: number, rows: number, radius: number): Uint8Array {
  if (radius <= 0) return source.slice()
  const out = new Uint8Array(source.length)
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (!source[r * cols + c]) continue
      for (let dr = -radius; dr <= radius; dr++) {
        for (let dc = -radius; dc <= radius; dc++) {
          const rr = r + dr
          const cc = c + dc
          if (rr >= 0 && cc >= 0 && rr < rows && cc < cols) out[rr * cols + cc] = 1
        }
      }
    }
  }
  return out
}

function removeIslands(inside: Uint8Array, cols: number, minSize: number) {
  const label = new Int32Array(inside.length).fill(-1)
  const sizes: number[] = []
  for (let start = 0; start < inside.length; start++) {
    if (!inside[start] || label[start] !== -1) continue
    const id = sizes.length
    let size = 0
    const stack = [start]
    label[start] = id
    while (stack.length > 0) {
      const i = stack.pop()!
      size++
      const c = i % cols
      const neighbors = [c > 0 ? i - 1 : -1, c < cols - 1 ? i + 1 : -1, i - cols, i + cols]
      for (const n of neighbors) {
        if (n < 0 || n >= inside.length || !inside[n] || label[n] !== -1) continue
        label[n] = id
        stack.push(n)
      }
    }
    sizes.push(size)
  }
  const largest = Math.max(0, ...sizes)
  for (let i = 0; i < inside.length; i++) {
    if (inside[i] && sizes[label[i]] < minSize && sizes[label[i]] < largest) inside[i] = 0
  }
}

function describeFootprint(inside: Uint8Array, cols: number, rows: number, cell: number, pad: number): Footprint {
  const rects = mergeCells(inside, cols, rows, cell, pad)
  let sumX = 0
  let sumY = 0
  let count = 0
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  const border: Array<[number, number]> = []
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const i = r * cols + c
      if (!inside[i]) continue
      const x = (c - pad + 0.5) * cell
      const y = (r - pad + 0.5) * cell
      sumX += x
      sumY += y
      count++
      minX = Math.min(minX, x - cell / 2)
      minY = Math.min(minY, y - cell / 2)
      maxX = Math.max(maxX, x + cell / 2)
      maxY = Math.max(maxY, y + cell / 2)
      const isBorder =
        c === 0 || r === 0 || c === cols - 1 || r === rows - 1 || !inside[i - 1] || !inside[i + 1] || !inside[i - cols] || !inside[i + cols]
      if (isBorder) border.push([x, y])
    }
  }
  const center: [number, number] = count > 0 ? [sumX / count, sumY / count] : [0, 0]
  border.sort(
    (a, b) => Math.atan2(a[1] - center[1], a[0] - center[0]) - Math.atan2(b[1] - center[1], b[0] - center[0])
  )
  return {
    cell,
    cols,
    rows,
    pad,
    inside,
    rects,
    edge: border,
    center,
    bounds: count > 0 ? { minX, minY, maxX, maxY } : { minX: 0, minY: 0, maxX: 0, maxY: 0 },
  }
}

/**
 * Celdas con losa → rectángulos: tramos de cada fila, unidos con los iguales de
 * la fila de abajo. `pad`: celdas de margen antes del origen del plano.
 */
export function mergeCells(inside: Uint8Array, cols: number, rows: number, cell: number, pad = 0): PlanRect[] {
  const rects: PlanRect[] = []
  let open = new Map<string, PlanRect>()
  for (let r = 0; r < rows; r++) {
    const next = new Map<string, PlanRect>()
    let c = 0
    while (c < cols) {
      if (!inside[r * cols + c]) {
        c++
        continue
      }
      const start = c
      while (c < cols && inside[r * cols + c]) c++
      const key = `${start}:${c}`
      const above = open.get(key)
      if (above) {
        above.h += cell
        next.set(key, above)
        open.delete(key)
      } else {
        const rect = { x: (start - pad) * cell, y: (r - pad) * cell, w: (c - start) * cell, h: cell }
        rects.push(rect)
        next.set(key, rect)
      }
    }
    open = next
  }
  return rects
}

/** La celda de la huella en la que cae un punto del plano tiene losa. */
export function isInsideFootprint(footprint: Footprint, x: number, y: number): boolean {
  const c = Math.floor(x / footprint.cell) + footprint.pad
  const r = Math.floor(y / footprint.cell) + footprint.pad
  if (c < 0 || r < 0 || c >= footprint.cols || r >= footprint.rows) return false
  return footprint.inside[r * footprint.cols + c] === 1
}
