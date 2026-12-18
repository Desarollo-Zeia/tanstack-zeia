import { useLayoutEffect, useMemo, useRef } from 'react'
import { BoxGeometry, CanvasTexture, Color, Float32BufferAttribute, Object3D, type InstancedMesh } from 'three'
import type { ThreeEvent } from '@react-three/fiber'
import type { SceneFloor, SceneSettings } from '../../lib/building-scene'
import { SCENE_COLORS } from '../../lib/scene-appearance'
import type { FloorState } from '../../lib/scene-view'

/** Espesor de los muros: los planos son líneas; en 3D se les da cuerpo. */
const WALL_THICKNESS = 0.12

/** Opacidad de losa y muros según el estado del piso. */
const SLAB_OPACITY: Record<Exclude<FloorState, 'hidden'>, number> = { normal: 0.6, active: 0.8, focus: 1, ghost: 0.035 }
const WALL_OPACITY: Record<Exclude<FloorState, 'hidden'>, number> = { normal: 0.12, active: 0.45, focus: 1, ghost: 0.018 }

/**
 * Un muro de 1 × 1 × 1 con la tapa oscura: visto desde arriba, los muros dibujan
 * el plano del piso, como el corte de una maqueta. Se escala por muro.
 */
function wallGeometry(): BoxGeometry {
  const geometry = new BoxGeometry(1, 1, 1)
  const side = new Color(SCENE_COLORS.wall)
  const top = new Color('#56626A')
  const colors: number[] = []
  // Caras de BoxGeometry: +x, −x, +y, −y, +z, −z (4 vértices cada una).
  for (let face = 0; face < 6; face++) {
    const color = face === 2 ? top : side
    for (let v = 0; v < 4; v++) colors.push(color.r, color.g, color.b)
  }
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3))
  return geometry
}

interface FloorLayerProps {
  floor: SceneFloor
  settings: SceneSettings
  state: Exclude<FloorState, 'hidden'>
  /** Color de la losa (más celeste cuanto más consume). */
  color: string
  /** Resaltado desde la lista de pisos o con el cursor encima. */
  highlighted: boolean
  /** Con los muros macizos se puede caminar entre ellos: en el recorrido no se pierde el detalle de la tapa. */
  onClick?: (event: ThreeEvent<MouseEvent>) => void
  onPointerOver?: (event: ThreeEvent<PointerEvent>) => void
  onPointerOut?: (event: ThreeEvent<PointerEvent>) => void
}

/**
 * Un piso: su losa (la huella de sus muros, en rectángulos) y sus muros
 * levantados. Cada uno es un solo objeto instanciado: un piso entero son dos
 * llamadas de dibujo, aunque tenga miles de muros.
 */
export function FloorLayer({ floor, settings, state, color, highlighted, onClick, onPointerOver, onPointerOut }: FloorLayerProps) {
  const slabRef = useRef<InstancedMesh>(null)
  const wallRef = useRef<InstancedMesh>(null)
  const geometry = useMemo(() => wallGeometry(), [])
  const wallCount = floor.walls.length / 4
  const { slabThickness, wallHeight } = settings

  useLayoutEffect(() => {
    const slab = slabRef.current
    if (!slab) return
    const dummy = new Object3D()
    floor.slab.forEach((rect, i) => {
      dummy.position.set(rect.x + rect.w / 2, floor.elevation - slabThickness / 2, rect.z + rect.d / 2)
      dummy.scale.set(rect.w, slabThickness, rect.d)
      dummy.updateMatrix()
      slab.setMatrixAt(i, dummy.matrix)
    })
    slab.instanceMatrix.needsUpdate = true
    slab.computeBoundingSphere()
    slab.computeBoundingBox()
  }, [floor, slabThickness])

  useLayoutEffect(() => {
    const walls = wallRef.current
    if (!walls) return
    const dummy = new Object3D()
    const w = floor.walls
    for (let i = 0; i < wallCount; i++) {
      const x1 = w[i * 4]
      const z1 = w[i * 4 + 1]
      const x2 = w[i * 4 + 2]
      const z2 = w[i * 4 + 3]
      const length = Math.hypot(x2 - x1, z2 - z1)
      dummy.position.set((x1 + x2) / 2, floor.elevation + wallHeight / 2, (z1 + z2) / 2)
      dummy.rotation.set(0, -Math.atan2(z2 - z1, x2 - x1), 0)
      dummy.scale.set(length + WALL_THICKNESS, wallHeight, WALL_THICKNESS)
      dummy.updateMatrix()
      walls.setMatrixAt(i, dummy.matrix)
    }
    walls.instanceMatrix.needsUpdate = true
    walls.computeBoundingSphere()
  }, [floor, wallCount, wallHeight])

  const slabOpacity = Math.min(1, SLAB_OPACITY[state] + (highlighted ? 0.25 : 0))
  const wallOpacity = Math.min(1, WALL_OPACITY[state] + (highlighted && state !== 'focus' ? 0.18 : 0))
  const slabColor = highlighted ? mixWithBrand(color) : color

  return (
    <group>
      <instancedMesh
        ref={slabRef}
        args={[undefined, undefined, floor.slab.length]}
        userData={{ floorId: floor.id }}
        onClick={onClick}
        onPointerOver={onPointerOver}
        onPointerOut={onPointerOut}
      >
        <boxGeometry args={[1, 1, 1]} />
        <meshLambertMaterial
          color={slabColor}
          transparent={slabOpacity < 1}
          opacity={slabOpacity}
          depthWrite={slabOpacity >= 1}
        />
      </instancedMesh>
      {wallCount > 0 && (
        // Los muros no reciben clics: así se puede elegir un tablero que está detrás de uno.
        <instancedMesh ref={wallRef} args={[geometry, undefined, wallCount]} raycast={() => null}>
          <meshLambertMaterial vertexColors transparent={wallOpacity < 1} opacity={wallOpacity} depthWrite={wallOpacity >= 1} />
        </instancedMesh>
      )}
    </group>
  )
}

function mixWithBrand(color: string): string {
  const base = new Color(color)
  return `#${base.lerp(new Color(SCENE_COLORS.brand), 0.18).getHexString()}`
}

/** Mancha del terreno: más marcada al centro y desvanecida hacia afuera (sin un borde que corte el lienzo). */
function groundTexture(): CanvasTexture | null {
  if (typeof document === 'undefined') return null
  const canvas = document.createElement('canvas')
  canvas.width = 128
  canvas.height = 128
  const context = canvas.getContext('2d')
  if (!context) return null
  // `alphaMap` lee el gris (blanco = opaco, negro = transparente), no la transparencia del canvas.
  const gradient = context.createRadialGradient(64, 64, 0, 64, 64, 64)
  gradient.addColorStop(0, '#ffffff')
  gradient.addColorStop(0.5, '#b0b0b0')
  gradient.addColorStop(1, '#000000')
  context.fillStyle = gradient
  context.fillRect(0, 0, 128, 128)
  return new CanvasTexture(canvas)
}

/** El terreno a nivel del piso 1: lo que está debajo (sótanos) se ve a través, más apagado. */
export function GroundPlane({ size }: { size: number }) {
  const texture = useMemo(() => groundTexture(), [])
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.03, 0]} raycast={() => null} renderOrder={-1}>
      <circleGeometry args={[size, 64]} />
      <meshBasicMaterial color="#DEDCD3" alphaMap={texture} transparent opacity={0.6} depthWrite={false} />
    </mesh>
  )
}
