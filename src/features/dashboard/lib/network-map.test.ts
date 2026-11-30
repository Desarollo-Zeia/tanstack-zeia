import { describe, expect, it } from 'vitest'
import {
  EMPTY_NETWORK_MODEL,
  pointKey,
  resolveNetworkSelection,
  selectionFromSearch,
  selectionToSearch,
  type NetworkMapModel,
  type NetworkPanelNode,
  type NetworkPointNode,
} from './network-map'

function pointNode(panelId: number, id: number): NetworkPointNode {
  return {
    key: pointKey(panelId, id),
    id,
    panelId,
    panelName: `Tablero ${panelId}`,
    name: `Punto ${id}`,
    deviceName: null,
    kwh: 10,
    shareOfPanel: 100,
    shareOfSede: 100,
    isActive: true,
    isOtherLoads: false,
    isPeak: false,
    description: null,
    channel: null,
    capacity: null,
    hardware: null,
    photoUrl: null,
    locationText: null,
    installationDate: null,
  }
}

function modelWith(panelId: number, pointIds: number[]): NetworkMapModel {
  const panel: NetworkPanelNode = {
    key: `panel-${panelId}`,
    id: panelId,
    name: `Tablero ${panelId}`,
    typeLabel: '',
    isSinglePhase: false,
    status: 'ready',
    kwh: 10,
    shareOfSede: 100,
    isPeak: false,
    mainMeterName: null,
    mainMeterId: null,
    points: pointIds.map((id) => pointNode(panelId, id)),
  }
  return { ...EMPTY_NETWORK_MODEL, panels: [panel], isComplete: true }
}

describe('selección del Mapa de Red en la URL', () => {
  it('sin tablero ni ?info=sede no hay nada elegido: el mapa se ve solo', () => {
    expect(selectionFromSearch(undefined, undefined)).toEqual({ kind: 'none' })
    expect(selectionFromSearch(undefined, undefined, 'otra-cosa')).toEqual({ kind: 'none' })
  })

  it('?info=sede abre el detalle de la sede', () => {
    expect(selectionFromSearch(undefined, undefined, 'sede')).toEqual({ kind: 'sede' })
  })

  it('si la URL trae un tablero, se muestra el tablero', () => {
    expect(selectionFromSearch('39', undefined, 'sede')).toEqual({ kind: 'panel', panelId: 39 })
  })

  it('lee el punto y la fila de otras cargas', () => {
    expect(selectionFromSearch('39', '120')).toEqual({ kind: 'point', panelId: 39, pointKey: pointKey(39, 120) })
    expect(selectionToSearch(selectionFromSearch('39', 'otras'))).toEqual({ tablero: '39', punto: 'otras', info: undefined })
  })

  it('cada selección se escribe en la URL', () => {
    expect(selectionToSearch({ kind: 'none' })).toEqual({ tablero: undefined, punto: undefined, info: undefined })
    expect(selectionToSearch({ kind: 'sede' })).toEqual({ tablero: undefined, punto: undefined, info: 'sede' })
    expect(selectionToSearch({ kind: 'panel', panelId: 39 })).toEqual({ tablero: '39', punto: undefined, info: undefined })
    expect(selectionToSearch({ kind: 'point', panelId: 39, pointKey: pointKey(39, 120) })).toEqual({
      tablero: '39',
      punto: '120',
      info: undefined,
    })
  })
})

describe('resolveNetworkSelection', () => {
  const model = modelWith(39, [120])

  it('un tablero que ya no está en la sede no abre ningún detalle', () => {
    expect(resolveNetworkSelection({ kind: 'panel', panelId: 99 }, model)).toEqual({ kind: 'none' })
  })

  it('un punto que todavía no cargó se queda en su tablero', () => {
    const resolved = resolveNetworkSelection({ kind: 'point', panelId: 39, pointKey: pointKey(39, 555) }, model)
    expect(resolved.kind).toBe('panel')
  })

  it('un punto que existe se resuelve con su tablero', () => {
    const resolved = resolveNetworkSelection({ kind: 'point', panelId: 39, pointKey: pointKey(39, 120) }, model)
    expect(resolved.kind === 'point' && resolved.point.id).toBe(120)
  })

  it('nada elegido y la sede pasan tal cual', () => {
    expect(resolveNetworkSelection({ kind: 'none' }, model)).toEqual({ kind: 'none' })
    expect(resolveNetworkSelection({ kind: 'sede' }, model)).toEqual({ kind: 'sede' })
  })
})
