import { useEffect, useLayoutEffect, useRef, type ComponentRef, type RefObject } from 'react'
import { PerspectiveCamera, Spherical, Vector3 } from 'three'
import { useFrame, useThree } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import type { SceneFloor } from '../../lib/building-scene'
import { EYE_HEIGHT, VIEW_DIRECTION, WALKER_RADIUS, type Framing, type WalkSpot } from '../../lib/scene-view'
import { moveWithCollision, type WallGrid } from '../../lib/walk-collision'
import type { WalkInput } from './walk-input'

// ─── Órbita ─────────────────────────────────────────────────────────────────

export type OrbitCommand =
  | { kind: 'rotate'; azimuth: number; polar: number }
  | { kind: 'zoom'; factor: number }

export interface OrbitFocus {
  /** Cambia cuando hay que mover la cámara. */
  key: string
  /** `building`: vista general; `floor`: el piso entero; `panel`: el tablero, sin cambiar el ángulo. */
  kind: 'building' | 'floor' | 'panel'
  framing: Framing
}

interface OrbitRigProps {
  focus: OrbitFocus
  /** Pedidos del teclado y de los botones (girar, acercar); se atienden en el siguiente cuadro. */
  commands: RefObject<OrbitCommand[]>
  reducedMotion: boolean
  maxDistance: number
}

type OrbitControlsImpl = ComponentRef<typeof OrbitControls>

const MIN_DISTANCE = 3
/** Proporción del lienzo para la que están pensados los encuadres (ancho / alto). */
const WIDE_ASPECT = 1.6
const MIN_POLAR = 0.08
const MAX_POLAR = Math.PI * 0.58

function asPerspective(camera: unknown): PerspectiveCamera | null {
  return camera instanceof PerspectiveCamera ? camera : null
}

/**
 * Girar, acercar y desplazar alrededor del edificio (OrbitControls). Al cambiar
 * lo enfocado (el edificio, un piso, un tablero) la cámara va hacia allá con un
 * movimiento suave; si el sistema pide menos movimiento, salta.
 */
export function OrbitRig({ focus, commands, reducedMotion, maxDistance }: OrbitRigProps) {
  const controls = useRef<OrbitControlsImpl>(null)
  const camera = useThree((state) => state.camera)
  const invalidate = useThree((state) => state.invalidate)
  const getState = useThree((state) => state.get)
  const goal = useRef<{ target: Vector3; position: Vector3 } | null>(null)
  const placed = useRef(false)
  // El encuadre se lee de aquí: cambia de objeto con cada dato que llega, y la cámara
  // solo se mueve cuando cambia lo enfocado (`focus.key`), no cuando se recalcula.
  const latest = useRef(focus)
  useLayoutEffect(() => {
    latest.current = focus
  })

  useLayoutEffect(() => {
    const perspective = asPerspective(camera)
    if (!perspective) return
    perspective.fov = 45
    perspective.near = 0.1
    perspective.far = maxDistance * 8
    perspective.updateProjectionMatrix()
  }, [camera, maxDistance])

  useEffect(() => {
    const orbit = controls.current
    if (!orbit) return
    const focus = latest.current
    const target = new Vector3(...focus.framing.target)
    const current = camera.position.clone().sub(orbit.target)
    let direction = new Vector3(...VIEW_DIRECTION)
    let distance = focus.framing.distance
    if (placed.current && focus.kind !== 'building' && current.lengthSq() > 0) {
      // Sin cambiar el ángulo: solo se mueve el centro (y la distancia, si hace falta).
      direction = current.clone().normalize()
      if (focus.kind === 'floor' && direction.y < 0.4) direction.setY(0.4).normalize()
      if (focus.kind === 'panel') distance = Math.min(Math.max(current.length(), 20), 60)
    }
    if (focus.kind !== 'panel') {
      // En un lienzo angosto (celular en vertical) entra menos a lo ancho: se aleja para que quepa.
      const { width, height } = getState().size
      // (No en proporción directa: el edificio se ve en diagonal y lo de arriba sobra en vertical.)
      distance *= Math.max(1, Math.pow(WIDE_ASPECT / (width / Math.max(1, height)), 0.75))
    }
    const position = target.clone().addScaledVector(direction, distance)
    if (!placed.current || reducedMotion) {
      // Primera vez (o sin animaciones): directo.
      orbit.target.copy(target)
      camera.position.copy(position)
      orbit.update()
      placed.current = true
      goal.current = null
    } else {
      goal.current = { target, position }
    }
    invalidate()
  }, [focus.key, camera, invalidate, reducedMotion, getState])

  useFrame((_, delta) => {
    const orbit = controls.current
    if (!orbit) return
    const queue = commands.current
    if (queue && queue.length > 0) {
      goal.current = null
      for (const command of queue.splice(0)) applyCommand(command, camera.position, orbit.target, maxDistance)
      orbit.update()
      invalidate()
    }
    const next = goal.current
    if (!next) return
    const t = 1 - Math.exp(-Math.min(delta, 0.1) * 6)
    orbit.target.lerp(next.target, t)
    camera.position.lerp(next.position, t)
    if (orbit.target.distanceTo(next.target) < 0.02 && camera.position.distanceTo(next.position) < 0.02) {
      orbit.target.copy(next.target)
      camera.position.copy(next.position)
      goal.current = null
    }
    orbit.update()
    invalidate()
  })

  return (
    <OrbitControls
      ref={controls}
      makeDefault
      enableDamping
      dampingFactor={0.12}
      minDistance={MIN_DISTANCE}
      maxDistance={maxDistance}
      minPolarAngle={MIN_POLAR}
      maxPolarAngle={MAX_POLAR}
      // Si la persona toma el control, se cancela el movimiento en curso.
      onStart={() => {
        goal.current = null
      }}
    />
  )
}

function applyCommand(command: OrbitCommand, position: Vector3, target: Vector3, maxDistance: number) {
  const offset = position.clone().sub(target)
  const spherical = new Spherical().setFromVector3(offset)
  if (command.kind === 'rotate') {
    spherical.theta += command.azimuth
    spherical.phi = Math.min(MAX_POLAR, Math.max(MIN_POLAR, spherical.phi + command.polar))
  } else {
    spherical.radius = Math.min(maxDistance, Math.max(MIN_DISTANCE, spherical.radius * command.factor))
  }
  position.copy(target).add(new Vector3().setFromSpherical(spherical))
}

// ─── Recorrido a pie ────────────────────────────────────────────────────────

const WALK_SPEED = 2.4
const RUN_SPEED = 5
const TURN_SPEED = 1.9
const LOOK_SPEED = 0.0035
const MAX_PITCH = 1.15
/** Hasta dónde se puede salir de la losa (metros). */
const BOUNDS_MARGIN = 2

interface WalkRigProps {
  floor: Pick<SceneFloor, 'id' | 'elevation' | 'bounds'>
  grid: WallGrid
  start: WalkSpot
  input: RefObject<WalkInput>
  /** Dónde está la persona, cada medio segundo (para los rótulos de lo que tiene cerca). */
  onMove: (x: number, z: number) => void
}

/**
 * Caminar por un piso a 1,6 m de altura: W/A/S/D o flechas para moverse,
 * arrastrar para mirar, Mayúsculas para ir más rápido. Los muros detienen el
 * paso (la persona se desliza a lo largo de ellos).
 */
export function WalkRig({ floor, grid, start, input, onMove }: WalkRigProps) {
  const camera = useThree((state) => state.camera)
  const gl = useThree((state) => state.gl)
  const invalidate = useThree((state) => state.invalidate)
  const walker = useRef({ x: start.x, z: start.z, yaw: start.yaw, pitch: -0.08 })
  const reported = useRef(0)

  // Sin balanceo: girar (yaw) y mirar arriba/abajo (pitch) en ese orden ('YXZ', en cada `rotation.set`).
  useLayoutEffect(() => {
    const perspective = asPerspective(camera)
    if (perspective) {
      perspective.fov = 70
      perspective.near = 0.05
      perspective.updateProjectionMatrix()
    }
  }, [camera])

  // Al entrar o al cambiar de piso: a su lugar de partida.
  useLayoutEffect(() => {
    walker.current = { x: start.x, z: start.z, yaw: start.yaw, pitch: -0.08 }
    camera.position.set(start.x, floor.elevation + EYE_HEIGHT, start.z)
    camera.rotation.set(-0.08, start.yaw, 0, 'YXZ')
    onMove(start.x, start.z)
    invalidate()
  }, [start, floor.elevation, camera, invalidate, onMove])

  // Arrastrar para mirar (mouse y pantalla táctil).
  useEffect(() => {
    const element = gl.domElement
    let dragging = false
    let lastX = 0
    let lastY = 0
    const down = (event: PointerEvent) => {
      if (event.button !== 0) return
      dragging = true
      lastX = event.clientX
      lastY = event.clientY
    }
    const move = (event: PointerEvent) => {
      if (!dragging) return
      const state = walker.current
      state.yaw -= (event.clientX - lastX) * LOOK_SPEED
      state.pitch = Math.min(MAX_PITCH, Math.max(-MAX_PITCH, state.pitch - (event.clientY - lastY) * LOOK_SPEED))
      lastX = event.clientX
      lastY = event.clientY
      invalidate()
    }
    const up = () => {
      dragging = false
    }
    element.addEventListener('pointerdown', down)
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
    return () => {
      element.removeEventListener('pointerdown', down)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
    }
  }, [gl, invalidate])

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.1)
    const walk = walker.current
    const keys = input.current?.keys ?? new Set<string>()
    const stick = input.current?.joystick ?? { x: 0, y: 0 }
    let forward = 0
    let strafe = 0
    let turn = 0
    if (keys.has('KeyW') || keys.has('ArrowUp')) forward += 1
    if (keys.has('KeyS') || keys.has('ArrowDown')) forward -= 1
    if (keys.has('KeyA')) strafe -= 1
    if (keys.has('KeyD')) strafe += 1
    if (keys.has('ArrowLeft')) turn += 1
    if (keys.has('ArrowRight')) turn -= 1
    forward -= stick.y
    strafe += stick.x
    const moving = forward !== 0 || strafe !== 0
    if (turn !== 0) walk.yaw += turn * TURN_SPEED * dt
    if (moving) {
      const speed = keys.has('ShiftLeft') || keys.has('ShiftRight') ? RUN_SPEED : WALK_SPEED
      const length = Math.min(1, Math.hypot(forward, strafe)) / (Math.hypot(forward, strafe) || 1)
      const sin = Math.sin(walk.yaw)
      const cos = Math.cos(walk.yaw)
      const dx = (-sin * forward + cos * strafe) * length * speed * dt
      const dz = (-cos * forward - sin * strafe) * length * speed * dt
      const [x, z] = moveWithCollision(grid, [walk.x, walk.z], [walk.x + dx, walk.z + dz], WALKER_RADIUS)
      const { minX, maxX, minZ, maxZ } = floor.bounds
      walk.x = Math.min(maxX + BOUNDS_MARGIN, Math.max(minX - BOUNDS_MARGIN, x))
      walk.z = Math.min(maxZ + BOUNDS_MARGIN, Math.max(minZ - BOUNDS_MARGIN, z))
    }
    camera.position.set(walk.x, floor.elevation + EYE_HEIGHT, walk.z)
    camera.rotation.set(walk.pitch, walk.yaw, 0, 'YXZ')
    if (moving && state.clock.elapsedTime - reported.current > 0.5) {
      reported.current = state.clock.elapsedTime
      onMove(walk.x, walk.z)
    }
    if (moving || turn !== 0) invalidate()
  })

  return null
}
