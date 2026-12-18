import { heatAlpha } from '@/features/dashboard/lib/building-twin'
import { floorRootView, floorValue, type FloorSummary } from '@/features/dashboard/lib/building-feeders'
import type { CurrencyCost } from '@/features/dashboard/lib/network-cost'
import { TONE_COLORS, type NetworkLayerView, type NodeView } from '@/features/dashboard/lib/network-layers'
import type { ScenePanel } from './building-scene'

/**
 * Cómo se ve cada cosa en el Edificio 3D, con la paleta de la web: el edificio
 * en blancos y grises cálidos, la energía en el celeste de la marca (más intenso
 * cuanto más consume) y el rojo solo para el de mayor consumo, como en el mapa.
 */
export const SCENE_COLORS = {
  brand: TONE_COLORS.flow,
  /** Menta del logo: lo que alimenta lo elegido (aguas abajo). */
  mint: '#85E3C4',
  peak: TONE_COLORS.peak,
  warning: TONE_COLORS.warning,
  idle: TONE_COLORS.idle,
  /** Celeste más claro: el tablero que menos consume. */
  low: '#BDEEF3',
  slab: '#FFFFFF',
  slabEdge: '#C9CFD3',
  wall: '#E4E5DF',
  feeder: '#A7AFB4',
  ink: '#1C1C1E',
} as const

function toRgb(hex: string): [number, number, number] {
  const value = parseInt(hex.replace('#', ''), 16)
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255]
}

/** Mezcla dos colores (`t` = 0 → `a`, 1 → `b`). */
export function mixHex(a: string, b: string, t: number): string {
  const k = Math.min(1, Math.max(0, Number.isFinite(t) ? t : 0))
  const [r1, g1, b1] = toRgb(a)
  const [r2, g2, b2] = toRgb(b)
  const channel = (x: number, y: number) => Math.round(x + (y - x) * k)
  return `#${[channel(r1, r2), channel(g1, g2), channel(b1, b2)].map((v) => v.toString(16).padStart(2, '0')).join('')}`
}

export interface PanelLook {
  color: string
  /** 0–1: su cifra respecto a la del tablero que más tiene. */
  intensity: number
  /** Sin consumo, sin datos o cargando: se dibuja apagado. */
  muted: boolean
  /** Cifra de la capa ("1,234" con su unidad), o null mientras no hay dato. */
  value: string | null
  unit: string
  caption: string | null
  badge: string | null
  aria: string
}

/** El aspecto de cada tablero de la escena según la capa elegida (las cifras del Mapa de Red). */
export function panelLooks(panels: readonly ScenePanel[], view: Pick<NetworkLayerView, 'panels'>): Map<string, PanelLook> {
  const views = panels.map((panel) => [panel, view.panels.get(panel.panelId)] as const)
  const top = Math.max(0, ...views.map(([, node]) => (node && node.value != null ? node.share : 0)))
  const looks = new Map<string, PanelLook>()
  for (const [panel, node] of views) looks.set(panel.key, lookOf(node, top))
  return looks
}

function lookOf(node: NodeView | undefined, top: number): PanelLook {
  if (!node) {
    return { color: SCENE_COLORS.idle, intensity: 0, muted: true, value: null, unit: '', caption: 'Cargando…', badge: null, aria: 'cargando' }
  }
  const intensity = top > 0 && node.value != null ? Math.min(1, node.share / top) : 0
  const color =
    node.tone === 'peak'
      ? SCENE_COLORS.peak
      : node.tone === 'warning'
        ? SCENE_COLORS.warning
        : node.tone === 'idle'
          ? SCENE_COLORS.idle
          : mixHex(SCENE_COLORS.low, SCENE_COLORS.brand, Math.pow(intensity, 0.7))
  return {
    color,
    intensity,
    muted: node.tone === 'idle' || node.value == null,
    value: node.value,
    unit: node.unit,
    caption: node.secondary,
    badge: node.badge,
    aria: node.aria,
  }
}

/** Cuánto del celeste del isométrico (`heatAlpha`) llevan las losas. */
const SLAB_TINT = 0.7

export interface FloorLook {
  /** Color de la losa: más celeste cuanto más consume el piso (como el gemelo isométrico). */
  color: string
  /** Lo que dice su rótulo: kWh y % de la sede, o «sin medidores». */
  value: string
  /** Con la capa Costo: lo que le toca de los cargos de energía. */
  cost: string | null
}

/** El aspecto de cada piso: su losa y su rótulo. */
export function floorLooks(
  floors: readonly FloorSummary[],
  totalKwh: number,
  view: Pick<NetworkLayerView, 'layer' | 'sede'>,
  sedeCost: CurrencyCost[]
): Map<string, FloorLook> {
  const highest = Math.max(0, ...floors.map((floor) => floor.kwh))
  const looks = new Map<string, FloorLook>()
  for (const floor of floors) {
    const share = highest > 0 ? floor.kwh / highest : 0
    const cost = view.layer === 'costo' && floor.measured.length > 0 ? floorRootView(floor, totalKwh, view, sedeCost) : null
    looks.set(floor.id, {
      // Más suave que en el isométrico: en 3D las losas son grandes y se ven varias a la vez.
      color: floor.measured.length > 0 ? mixHex(SCENE_COLORS.slab, SCENE_COLORS.brand, heatAlpha(share) * SLAB_TINT) : SCENE_COLORS.slab,
      value: floorValue(floor, totalKwh),
      cost: cost?.value ?? null,
    })
  }
  return looks
}
