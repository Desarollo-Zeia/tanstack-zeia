import { Line } from '@react-three/drei'
import type { SceneFeeder } from '../../lib/building-scene'
import { SCENE_COLORS } from '../../lib/scene-appearance'

export type FeederTone = 'route' | 'downstream' | 'normal' | 'dim'

const STYLE: Record<FeederTone, { color: string; width: number; opacity: number }> = {
  route: { color: SCENE_COLORS.brand, width: 3.2, opacity: 1 },
  downstream: { color: SCENE_COLORS.mint, width: 2.6, opacity: 1 },
  normal: { color: SCENE_COLORS.feeder, width: 1.4, opacity: 0.9 },
  dim: { color: SCENE_COLORS.feeder, width: 1, opacity: 0.3 },
}

/**
 * Un alimentador conocido entre dos tableros con medidor: sube a la bandeja, va
 * por ella (y por un montante si cambia de piso) y baja al que lo alimenta. Con
 * grosor fijo en pantalla, para leerse igual de lejos y de cerca.
 */
export function FeederLine({ feeder, tone }: { feeder: SceneFeeder; tone: FeederTone }) {
  const style = STYLE[tone]
  const highlighted = tone === 'route' || tone === 'downstream'
  return (
    // Siempre en la pasada transparente: si no, los muros y losas translúcidos se pintan encima y la lavan.
    <Line
      points={feeder.points}
      color={style.color}
      lineWidth={style.width}
      transparent
      opacity={style.opacity}
      depthTest={!highlighted}
      depthWrite={false}
      renderOrder={highlighted ? 12 : 2}
      raycast={() => null}
    />
  )
}
