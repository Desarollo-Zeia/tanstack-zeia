import { useMemo, useRef } from 'react'
import { CanvasTexture, Vector3, type Mesh } from 'three'
import { useFrame, type ThreeEvent } from '@react-three/fiber'
import { Html } from '@react-three/drei'
import { cn } from '@/lib/utils'
import { CABINET, type ScenePanel, type Vec3 } from '../../lib/building-scene'
import { SCENE_COLORS, type PanelLook } from '../../lib/scene-appearance'

/** Disco blanco: se tiñe con el color de cada tablero. */
function drawDisc(): CanvasTexture | null {
  if (typeof document === 'undefined') return null
  const canvas = document.createElement('canvas')
  canvas.width = 64
  canvas.height = 64
  const context = canvas.getContext('2d')
  if (!context) return null
  context.fillStyle = '#ffffff'
  context.beginPath()
  context.arc(32, 32, 28, 0, Math.PI * 2)
  context.fill()
  const texture = new CanvasTexture(canvas)
  texture.needsUpdate = true
  return texture
}

/** Anillo punteado: el marcador de los tableros en posición aproximada. */
function drawRing(): CanvasTexture | null {
  if (typeof document === 'undefined') return null
  const canvas = document.createElement('canvas')
  canvas.width = 64
  canvas.height = 64
  const context = canvas.getContext('2d')
  if (!context) return null
  context.strokeStyle = '#ffffff'
  context.lineWidth = 9
  context.setLineDash([9, 6])
  context.beginPath()
  context.arc(32, 32, 24, 0, Math.PI * 2)
  context.stroke()
  const texture = new CanvasTexture(canvas)
  texture.needsUpdate = true
  return texture
}

// Las dos texturas se dibujan una vez y las comparten todos los marcadores.
let disc: CanvasTexture | null | undefined
let ring: CanvasTexture | null | undefined
const discTexture = () => (disc === undefined ? (disc = drawDisc()) : disc)
const ringTexture = () => (ring === undefined ? (ring = drawRing()) : ring)

export type PanelEmphasis = 'selected' | 'hovered' | 'route' | 'normal' | 'dim'

interface PanelMarkerProps {
  panel: ScenePanel
  look: PanelLook
  emphasis: PanelEmphasis
  /** Rótulo a la vista (piso aislado, elegido o con el cursor encima). */
  showLabel: boolean
  floorName: string
  onClick: (event: ThreeEvent<MouseEvent>) => void
  onPointerOver: (event: ThreeEvent<PointerEvent>) => void
  onPointerOut: (event: ThreeEvent<PointerEvent>) => void
}

/**
 * Un tablero con medidor: su gabinete (0,6 × 1,8 m) en su lugar del piso y, encima,
 * un marcador del mismo tamaño en pantalla a cualquier distancia, para encontrarlo
 * en todo el edificio. El color es el de su consumo; el elegido lleva un anillo en el piso.
 */
export function PanelMarker({ panel, look, emphasis, showLabel, floorName, onClick, onPointerOver, onPointerOut }: PanelMarkerProps) {
  const discMap = discTexture()
  const ringMap = ringTexture()
  const [x, y, z] = panel.position
  const strong = emphasis === 'selected' || emphasis === 'hovered'
  const dim = emphasis === 'dim'
  const markerSize = emphasis === 'selected' ? 0.034 : emphasis === 'hovered' || emphasis === 'route' ? 0.028 : 0.022
  const handlers = { onClick, onPointerOver, onPointerOut }

  return (
    <group position={[x, y, z]} userData={{ panelKey: panel.key }}>
      <mesh position={[0, CABINET.height / 2, 0]} userData={{ panelKey: panel.key }} {...handlers}>
        <boxGeometry args={[CABINET.width, CABINET.height, CABINET.depth]} />
        <meshStandardMaterial
          color={look.color}
          emissive={look.color}
          emissiveIntensity={strong ? 0.55 : 0.18}
          roughness={0.55}
          metalness={0.05}
          transparent={dim || panel.approximate}
          opacity={dim ? 0.35 : panel.approximate ? 0.7 : 1}
        />
      </mesh>

      {/* Marcador: siempre del mismo tamaño en pantalla y visible a través del edificio */}
      <sprite position={[0, CABINET.height + 0.7, 0]} scale={[markerSize * 1.35, markerSize * 1.35, 1]} renderOrder={20} userData={{ panelKey: panel.key }} {...handlers}>
        <spriteMaterial map={discMap} color="#ffffff" sizeAttenuation={false} depthTest={false} transparent opacity={dim ? 0.4 : 1} />
      </sprite>
      <sprite position={[0, CABINET.height + 0.7, 0]} scale={[markerSize, markerSize, 1]} renderOrder={21} raycast={() => null}>
        <spriteMaterial
          map={panel.approximate ? ringMap : discMap}
          color={look.color}
          sizeAttenuation={false}
          depthTest={false}
          transparent
          opacity={dim ? 0.4 : 1}
        />
      </sprite>

      {emphasis === 'selected' && <SelectionRing color={SCENE_COLORS.brand} />}

      {showLabel && (
        <Html position={[0, CABINET.height + 0.7, 0]} zIndexRange={[40, 0]} style={{ pointerEvents: 'none' }}>
          <div
            className={cn(
              'w-max max-w-[220px] -translate-x-1/2 -translate-y-[calc(100%+14px)] rounded-lg border bg-white/95 px-2 py-1 shadow-soft backdrop-blur-sm',
              strong ? 'border-primary/50' : 'border-border/80'
            )}
          >
            <p className={cn('truncate text-[11px] font-semibold leading-tight text-foreground', !strong && 'text-[10px]')}>{panel.name}</p>
            <p className="font-mono text-[10px] leading-tight tabular-nums text-text-secondary">
              {look.value != null ? `${look.value} ${look.unit}`.trim() : (look.caption ?? '—')}
              {strong && <span className="text-text-muted"> · {floorName}</span>}
            </p>
            {strong && panel.approximate && <p className="text-[10px] leading-tight text-text-muted">Posición aproximada</p>}
          </div>
        </Html>
      )}
    </group>
  )
}

/** Anillo en el piso alrededor del tablero elegido. */
function SelectionRing({ color }: { color: string }) {
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 0]} raycast={() => null}>
      <ringGeometry args={[0.75, 0.95, 48]} />
      <meshBasicMaterial color={color} transparent opacity={0.85} depthWrite={false} />
    </mesh>
  )
}

// ─── Pulsos de energía por la ruta ──────────────────────────────────────────

interface PulsePath {
  points: Vector3[]
  lengths: number[]
  total: number
}

function pathOf(points: Vec3[]): PulsePath {
  const vectors = points.map(([x, y, z]) => new Vector3(x, y, z))
  const lengths = [0]
  for (let i = 1; i < vectors.length; i++) lengths.push(lengths[i - 1] + vectors[i].distanceTo(vectors[i - 1]))
  return { points: vectors, lengths, total: lengths[lengths.length - 1] }
}

function pointAt(path: PulsePath, distance: number, out: Vector3): Vector3 {
  const d = ((distance % path.total) + path.total) % path.total
  let i = 1
  while (i < path.lengths.length - 1 && path.lengths[i] < d) i++
  const span = path.lengths[i] - path.lengths[i - 1] || 1
  return out.lerpVectors(path.points[i - 1], path.points[i], (d - path.lengths[i - 1]) / span)
}

const PULSES_PER_FEEDER = 3
const PULSE_SPEED = 7 // m/s

/**
 * La energía que llega a lo elegido: puntos que corren por cada alimentador de
 * su ruta, del que alimenta al alimentado. Sin ellos si el sistema pide menos movimiento.
 */
export function EnergyPulses({ routes, color }: { routes: Vec3[][]; color: string }) {
  const paths = useMemo(() => routes.map((points) => pathOf([...points].reverse())).filter((path) => path.total > 0), [routes])
  const meshes = useRef<Array<Mesh | null>>([])
  const elapsed = useRef(0)

  useFrame((state, delta) => {
    elapsed.current += Math.min(delta, 0.1)
    let i = 0
    for (const path of paths) {
      for (let k = 0; k < PULSES_PER_FEEDER; k++) {
        const mesh = meshes.current[i++]
        if (mesh) pointAt(path, elapsed.current * PULSE_SPEED + (k / PULSES_PER_FEEDER) * path.total, mesh.position)
      }
    }
    state.invalidate()
  })

  return (
    <group>
      {paths.flatMap((_, p) =>
        Array.from({ length: PULSES_PER_FEEDER }, (_, k) => (
          <mesh
            key={`${p}-${k}`}
            ref={(mesh) => {
              meshes.current[p * PULSES_PER_FEEDER + k] = mesh
            }}
            raycast={() => null}
            renderOrder={15}
          >
            <sphereGeometry args={[0.16, 12, 8]} />
            <meshBasicMaterial color={color} depthTest={false} transparent opacity={0.95} />
          </mesh>
        ))
      )}
    </group>
  )
}
