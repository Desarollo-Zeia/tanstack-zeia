import { describe, expect, it } from 'vitest'
import { NETWORK_LAYOUT as L, branchPath, layoutNetworkMap, pointsLeft, spineX } from './network-map-layout'

describe('layoutNetworkMap (diagrama de arriba hacia abajo)', () => {
  it('reparte el ancho en una columna por tablero y la barra va del primer centro al último', () => {
    const layout = layoutNetworkMap([
      { key: 'a', rowCount: 1 },
      { key: 'b', rowCount: 1 },
      { key: 'c', rowCount: 1 },
      { key: 'd', rowCount: 1 },
    ])

    expect(layout.columns.map((c) => c.leftPct)).toEqual([0, 25, 50, 75])
    expect(layout.columns.map((c) => c.centerPct)).toEqual([12.5, 37.5, 62.5, 87.5])
    expect(layout.busStartPct).toBe(12.5)
    expect(layout.busEndPct).toBe(87.5)
    expect(layout.minWidth).toBe(4 * L.minColumnWidth)
    expect(layout.maxWidth).toBe(4 * L.maxColumnWidth)
  })

  it('apila los puntos debajo de su tablero y el alto sale de la columna más larga', () => {
    const layout = layoutNetworkMap([
      { key: 'a', rowCount: 3 },
      { key: 'b', rowCount: 1 },
    ])
    const firstTop = L.panelHeight + L.firstRowGap
    const step = L.rowHeight + L.rowGap

    expect(layout.columns[0].rows.map((r) => r.top)).toEqual([firstTop, firstTop + step, firstTop + 2 * step])
    expect(layout.columns[0].rows[0].centerY).toBe(firstTop + L.rowHeight / 2)
    expect(layout.columns[0].height).toBe(firstTop + 2 * step + L.rowHeight)
    expect(layout.columns[1].height).toBe(firstTop + L.rowHeight)
    expect(layout.panelTop).toBe(L.sedeHeight + L.trunkLength + L.feederLength)
    expect(layout.height).toBe(layout.panelTop + layout.columns[0].height + L.bottomPadding)
  })

  it('con un solo tablero la barra queda en el centro, bajo la sede', () => {
    const layout = layoutNetworkMap([{ key: 'a', rowCount: 2 }])

    expect(layout.columns[0].centerPct).toBe(50)
    expect(layout.busStartPct).toBe(50)
    expect(layout.busEndPct).toBe(50)
    // Nunca más angosto que la tarjeta de la sede.
    expect(layout.minWidth).toBe(Math.max(L.minColumnWidth, L.sedeWidth))
  })

  it('el circuito sale de la base del tablero por su barra y entra al punto por la izquierda', () => {
    const d = branchPath(L.panelHeight + L.firstRowGap + L.rowHeight / 2)

    expect(d.startsWith(`M ${spineX()} ${L.panelHeight} `)).toBe(true)
    expect(d.endsWith(`H ${pointsLeft()}`)).toBe(true)
  })
})
