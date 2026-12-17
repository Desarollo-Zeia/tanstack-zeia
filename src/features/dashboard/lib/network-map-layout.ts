/**
 * Geometría del diagrama del Mapa de Red, de arriba hacia abajo:
 *
 *                  [ Sede ]
 *                     │                 ← tronco
 *     ●───────────────┴───────────────●  ← barra principal
 *     │               │               │  ← alimentadores
 *  [Tablero]      [Tablero]      [Tablero]
 *   ├─ punto       ├─ punto       ├─ punto   ← cada punto cuelga de la barra
 *   └─ punto       └─ punto       └─ punto     de su tablero
 *
 * Horizontal: una columna por tablero, todas del mismo ancho y en % del
 * diagrama, así llena el espacio disponible (con o sin el panel de detalle)
 * sin medir el DOM. Vertical: px fijos calculados con la cantidad de filas de
 * cada columna; los nodos HTML y los conductores SVG comparten esas coordenadas.
 */
export interface NetworkLayoutConfig {
  sedeWidth: number
  sedeHeight: number
  /** De la base de la sede a la barra principal. */
  trunkLength: number
  /** De la barra principal al borde superior de los tableros. */
  feederLength: number
  panelHeight: number
  /** Margen a cada lado dentro de la columna: entre dos tableros queda el doble. */
  columnPadding: number
  /** Por debajo de este ancho por columna el diagrama se desplaza en horizontal. */
  minColumnWidth: number
  /** Con pocos tableros las columnas no crecen más que esto (el diagrama se centra). */
  maxColumnWidth: number
  /** Barra de los puntos: distancia desde el borde izquierdo del tablero. */
  spineOffset: number
  /** Los puntos empiezan a esta distancia del borde izquierdo del tablero. */
  pointIndent: number
  /** Entre la base del tablero y su primer punto. */
  firstRowGap: number
  rowHeight: number
  rowGap: number
  bottomPadding: number
}

export const NETWORK_LAYOUT: NetworkLayoutConfig = {
  sedeWidth: 340,
  sedeHeight: 84,
  trunkLength: 28,
  feederLength: 28,
  panelHeight: 108,
  columnPadding: 8,
  minColumnWidth: 208,
  maxColumnWidth: 380,
  spineOffset: 14,
  pointIndent: 30,
  firstRowGap: 14,
  rowHeight: 54,
  rowGap: 8,
  bottomPadding: 8,
}

export interface NetworkRowLayout {
  /** Relativos al borde superior de la columna (el borde superior del tablero). */
  top: number
  centerY: number
}

export interface NetworkColumnLayout {
  key: string
  /** Borde izquierdo, ancho y centro de la columna, en % del ancho del diagrama. */
  leftPct: number
  widthPct: number
  centerPct: number
  /** Alto de la columna: el tablero y sus filas. */
  height: number
  rows: NetworkRowLayout[]
}

export interface NetworkLayout {
  columns: NetworkColumnLayout[]
  height: number
  minWidth: number
  maxWidth: number
  /** y de la barra principal. */
  busY: number
  /** y del borde superior de los tableros (donde empiezan las columnas). */
  panelTop: number
  /** Extremos de la barra principal: centros de la primera y la última columna, en %. */
  busStartPct: number
  busEndPct: number
}

export function layoutNetworkMap(
  panels: Array<{ key: string; rowCount: number }>,
  L: NetworkLayoutConfig = NETWORK_LAYOUT
): NetworkLayout {
  const count = Math.max(1, panels.length)
  const widthPct = 100 / count
  const busY = L.sedeHeight + L.trunkLength
  const panelTop = busY + L.feederLength
  const firstRowTop = L.panelHeight + L.firstRowGap

  const columns = panels.map(({ key, rowCount }, index): NetworkColumnLayout => {
    const rows = Array.from({ length: Math.max(0, rowCount) }, (_, j) => {
      const top = firstRowTop + j * (L.rowHeight + L.rowGap)
      return { top, centerY: top + L.rowHeight / 2 }
    })
    const last = rows[rows.length - 1]
    return {
      key,
      leftPct: index * widthPct,
      widthPct,
      centerPct: (index + 0.5) * widthPct,
      height: last ? last.top + L.rowHeight : L.panelHeight,
      rows,
    }
  })

  const tallest = columns.reduce((max, column) => Math.max(max, column.height), L.panelHeight)
  return {
    columns,
    height: panelTop + tallest + L.bottomPadding,
    minWidth: Math.max(count * L.minColumnWidth, L.sedeWidth),
    maxWidth: Math.max(count * L.maxColumnWidth, L.sedeWidth),
    busY,
    panelTop,
    busStartPct: columns[0]?.centerPct ?? 50,
    busEndPct: columns[columns.length - 1]?.centerPct ?? 50,
  }
}

/** x de la barra de los puntos dentro de su columna (px). */
export function spineX(L: NetworkLayoutConfig = NETWORK_LAYOUT): number {
  return L.columnPadding + L.spineOffset
}

/** x del borde izquierdo de los puntos dentro de su columna (px). */
export function pointsLeft(L: NetworkLayoutConfig = NETWORK_LAYOUT): number {
  return L.columnPadding + L.pointIndent
}

/**
 * Circuito tablero → punto, en coordenadas de la columna: baja por la barra de
 * los puntos desde la base del tablero y entra al punto con una esquina redondeada.
 */
export function branchPath(toY: number, L: NetworkLayoutConfig = NETWORK_LAYOUT): string {
  const x0 = spineX(L)
  const x1 = pointsLeft(L)
  const y0 = L.panelHeight
  const r = Math.max(0, Math.min(8, (toY - y0) / 2, x1 - x0))
  return `M ${x0} ${y0} V ${toY - r} Q ${x0} ${toY} ${x0 + r} ${toY} H ${x1}`
}

/** Grosor del conductor según la fracción de energía que transporta (escala raíz para que lo pequeño se vea). */
export function flowWidth(share: number, min: number, max: number): number {
  const s = Math.min(1, Math.max(0, Number.isFinite(share) ? share : 0))
  return min + (max - min) * Math.sqrt(s)
}

/** Más energía → el flujo animado avanza más rápido. */
export function flowDuration(share: number): string {
  const s = Math.min(1, Math.max(0, Number.isFinite(share) ? share : 0))
  return `${(2.6 - 1.4 * s).toFixed(2)}s`
}
