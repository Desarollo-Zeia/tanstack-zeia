import { useCallback, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { Canvas, type ThreeEvent } from '@react-three/fiber'
import { Html } from '@react-three/drei'
import { cn } from '@/lib/utils'
import type { BuildingScene, SceneFloor, ScenePanel, Vec3 } from '../../lib/building-scene'
import { SCENE_COLORS, type PanelLook } from '../../lib/scene-appearance'
import {
  WALKER_RADIUS,
  cameraPosition,
  floorStateOf,
  frameBuilding,
  frameFloor,
  framePanel,
  neighborFloor,
  routeHighlight,
  walkStart,
  yawTowards,
  type WalkSpot,
} from '../../lib/scene-view'
import { buildWallGrid, collides, findFreeSpot, findViewpoint } from '../../lib/walk-collision'
import { OrbitRig, WalkRig, type OrbitCommand, type OrbitFocus } from './camera-rigs'
import { WALK_KEYS, type WalkInput } from './walk-input'
import { FloorLayer, GroundPlane } from './scene-floors'
import { EnergyPulses, PanelMarker, type PanelEmphasis } from './scene-panels'
import { FeederLine, type FeederTone } from './scene-feeders'
import { FloorStepper, OrbitButtons, WalkJoystick } from './walk-overlay'
import type { Building3dMode } from '../../hooks/use-building-3d-filters'

export interface Building3dViewProps {
  scene: BuildingScene
  panelLooks: ReadonlyMap<string, PanelLook>
  /** Color de la losa de cada piso (más celeste cuanto más consume). */
  floorColors: ReadonlyMap<string, string>
  selectedKey: string | null
  /** Piso aislado: los de arriba no se dibujan y los de abajo apenas se insinúan. En el recorrido, el piso donde se camina. */
  isolatedFloorId: string | null
  /** Piso resaltado desde la lista de pisos. */
  highlightedFloorId: string | null
  mode: Building3dMode
  reducedMotion: boolean
  /** Pantalla táctil: joystick para caminar y menos resolución. */
  coarsePointer: boolean
  ariaLabel: string
  onSelectPanel: (key: string) => void
  /** Clic en la losa de un piso: el resumen de la sede. */
  onSelectFloor: (floorId: string) => void
  /** Clic fuera del edificio: no queda nada elegido. */
  onClear: () => void
  /** Cambio de piso durante el recorrido (botones o RePág / AvPág). */
  onWalkFloor: (floorId: string) => void
  /** Se perdió el contexto de WebGL (la tarjeta gráfica lo liberó): la página muestra la vista 2D. */
  onContextLost: () => void
}

/** Hacia dónde apunta la cámara en órbita. */
type Aim = { kind: 'panel' | 'floor' | 'building'; id: string }

/** Un clic que se arrastró más que esto (px) fue para girar o mirar, no para elegir. */
const CLICK_SLOP = 6
/** En el recorrido se rotulan los tableros a menos de esta distancia (m). */
const NEARBY_LABELS = 14
/** Si no hay desde dónde ver el tablero, se empieza en un lugar con este espacio libre alrededor (m). */
const OPEN_SPOT = 1

/**
 * El edificio en 3D: los pisos apilados con sus muros, los tableros con medidor
 * y los alimentadores conocidos. Se gira y se acerca (órbita) o se camina por un
 * piso (recorrido). Solo dibuja cuando algo cambia (`frameloop="demand"`).
 */
export default function Building3dView(props: Building3dViewProps) {
  const {
    scene,
    panelLooks,
    floorColors,
    selectedKey,
    isolatedFloorId,
    highlightedFloorId,
    mode,
    reducedMotion,
    coarsePointer,
    ariaLabel,
    onSelectPanel,
    onSelectFloor,
    onClear,
    onWalkFloor,
    onContextLost,
  } = props
  const hintId = useId()
  const invalidateRef = useRef<(() => void) | null>(null)
  const commands = useRef<OrbitCommand[]>([])
  const input = useRef<WalkInput>({ keys: new Set(), joystick: { x: 0, y: 0 } })
  const pointerDown = useRef<[number, number] | null>(null)
  const [hoveredKey, setHoveredKey] = useState<string | null>(null)
  const [hoveredFloor, setHoveredFloor] = useState<string | null>(null)
  const [walker, setWalker] = useState<[number, number] | null>(null)
  const [resetCount, setResetCount] = useState(0)

  const redraw = useCallback(() => invalidateRef.current?.(), [])
  const isolated = isolatedFloorId ? (scene.floorsById.get(isolatedFloorId) ?? null) : null
  const selected = selectedKey ? (scene.panelsByKey.get(selectedKey) ?? null) : null
  const walkFloor = mode === 'recorrido' ? isolated : null

  // ─── Cámara ───────────────────────────────────────────────────────────────
  // Se mueve hacia lo nuevo (un tablero elegido, un piso aislado o «Vista general»); al soltar
  // lo elegido se queda donde está.
  const [aim, setAim] = useState<{ selected: string | null; isolated: string | null; reset: number; target: Aim }>(() => ({
    selected: selectedKey,
    isolated: isolatedFloorId,
    reset: 0,
    target: selectedKey ? { kind: 'panel', id: selectedKey } : isolatedFloorId ? { kind: 'floor', id: isolatedFloorId } : { kind: 'building', id: 'building' },
  }))
  if (aim.selected !== selectedKey || aim.isolated !== isolatedFloorId || aim.reset !== resetCount) {
    // Ajuste en el render (sin efecto): qué cambió decide adónde mira la cámara.
    let target = aim.target
    if (aim.reset !== resetCount) target = { kind: 'building', id: `reset-${resetCount}` }
    else if (aim.isolated !== isolatedFloorId) {
      target = isolatedFloorId ? { kind: 'floor', id: isolatedFloorId } : selectedKey ? { kind: 'panel', id: selectedKey } : { kind: 'building', id: 'building' }
    } else if (selectedKey) target = { kind: 'panel', id: selectedKey }
    setAim({ selected: selectedKey, isolated: isolatedFloorId, reset: resetCount, target })
  }
  const focus = useMemo((): OrbitFocus => {
    const { target } = aim
    const panel = target.kind === 'panel' ? scene.panelsByKey.get(target.id) : undefined
    const floor = target.kind === 'floor' ? scene.floorsById.get(target.id) : undefined
    if (panel) return { key: `panel-${target.id}`, kind: 'panel', framing: framePanel(panel) }
    if (floor) return { key: `floor-${target.id}`, kind: 'floor', framing: frameFloor(floor) }
    return { key: target.id, kind: 'building', framing: frameBuilding(scene) }
  }, [aim, scene])
  const overview = useMemo(() => frameBuilding(scene), [scene])
  const maxDistance = overview.distance * 2.5
  const initialPosition = useMemo((): Vec3 => cameraPosition(overview), [overview])

  // ─── Recorrido: dónde se empieza en cada piso ─────────────────────────────
  const grid = useMemo(() => (walkFloor ? buildWallGrid(walkFloor.walls) : null), [walkFloor])
  const [walkStartState, setWalkStartState] = useState<{ floorId: string; spot: WalkSpot } | null>(null)
  if (walkFloor && grid && walkStartState?.floorId !== walkFloor.id) {
    // Ajuste en el render (sin efecto): al entrar al recorrido o al cambiar de piso, frente a lo elegido.
    const onFloor = scene.panels.filter((panel) => panel.floorId === walkFloor.id)
    // Se empieza mirando un tablero: el elegido o, si no, el más cercano al centro del piso.
    const here =
      (selected && selected.floorId === walkFloor.id ? selected : null) ??
      onFloor.reduce<ScenePanel | null>((best, panel) => {
        const distance = (p: ScenePanel) => Math.hypot(p.position[0] - walkFloor.center[0], p.position[2] - walkFloor.center[1])
        return !best || distance(panel) < distance(best) ? panel : best
      }, null)
    const spot = walkStart(walkFloor, onFloor, here)
    const { minX, maxX, minZ, maxZ } = walkFloor.bounds
    // Frente al tablero, con espacio y sin muros en medio. Si está encerrado (cuartos eléctricos,
    // ductos), lo más cerca posible con un metro libre alrededor: su marcador se ve a través del muro.
    const view = here ? findViewpoint(grid, [here.position[0], here.position[2]], WALKER_RADIUS + 0.05) : null
    const inside = (px: number, pz: number) => px > minX && px < maxX && pz > minZ && pz < maxZ
    const near: [number, number] = here ? [here.position[0], here.position[2]] : [spot.x, spot.z]
    const roomy = findFreeSpot(grid, near, OPEN_SPOT, 25, inside)
    const [x, z] = view ?? (collides(grid, roomy[0], roomy[1], OPEN_SPOT) ? findFreeSpot(grid, near, WALKER_RADIUS + 0.05, 25, inside) : roomy)
    setWalkStartState({ floorId: walkFloor.id, spot: { x, z, yaw: here ? yawTowards(x, z, here.position[0], here.position[2]) : spot.yaw } })
  }
  if (!walkFloor && walkStartState) setWalkStartState(null)
  const handleWalkerMove = useCallback((x: number, z: number) => setWalker([x, z]), [])

  // ─── Qué se resalta ───────────────────────────────────────────────────────
  const route = useMemo(() => routeHighlight(scene, selectedKey), [scene, selectedKey])
  const routeKeys = useMemo(() => new Set([...route.route, ...route.downstream]), [route])
  const selectedFloor = selected ? (scene.floorsById.get(selected.floorId) ?? null) : null
  const stateOf = (floor: SceneFloor) => floorStateOf(floor, isolated, walkFloor ? null : selectedFloor)
  const visibleFloors = scene.floors.filter((floor) => stateOf(floor) !== 'hidden')
  const visibleFloorIds = new Set(visibleFloors.map((floor) => floor.id))
  const pulses = useMemo(
    () => (reducedMotion ? [] : scene.feeders.filter((feeder) => route.upstream.has(feeder.id)).map((feeder) => feeder.points)),
    [reducedMotion, scene.feeders, route]
  )

  const emphasisOf = (panel: ScenePanel): PanelEmphasis => {
    if (panel.key === selectedKey) return 'selected'
    if (panel.key === hoveredKey) return 'hovered'
    if (routeKeys.has(panel.key)) return 'route'
    const floor = scene.floorsById.get(panel.floorId)
    return floor && stateOf(floor) === 'ghost' ? 'dim' : 'normal'
  }
  const labelled = (panel: ScenePanel): boolean => {
    if (panel.key === selectedKey || panel.key === hoveredKey || route.route.includes(panel.key)) return true
    if (walkFloor) {
      return panel.floorId === walkFloor.id && walker != null && Math.hypot(panel.position[0] - walker[0], panel.position[2] - walker[1]) < NEARBY_LABELS
    }
    return isolated != null && panel.floorId === isolated.id
  }
  const feederTone = (id: string, from: string, to: string): FeederTone | null => {
    const fromFloor = scene.panelsByKey.get(from)?.floorId
    const toFloor = scene.panelsByKey.get(to)?.floorId
    const shown = (fromFloor && visibleFloorIds.has(fromFloor)) || (toFloor && visibleFloorIds.has(toFloor))
    if (route.upstream.has(id)) return 'route'
    if (route.downstream.has(id)) return 'downstream'
    if (!shown) return null
    if (isolated && fromFloor !== isolated.id && toFloor !== isolated.id) return 'dim'
    return 'normal'
  }

  // ─── Clics ────────────────────────────────────────────────────────────────
  const panelHandlers = (panel: ScenePanel) => ({
    onClick: (event: ThreeEvent<MouseEvent>) => {
      event.stopPropagation()
      if (event.delta > CLICK_SLOP) return
      onSelectPanel(panel.key)
    },
    onPointerOver: (event: ThreeEvent<PointerEvent>) => {
      event.stopPropagation()
      setHoveredKey(panel.key)
    },
    onPointerOut: () => setHoveredKey((current) => (current === panel.key ? null : current)),
  })
  const floorHandlers = (floor: SceneFloor) => ({
    onClick: (event: ThreeEvent<MouseEvent>) => {
      // Si detrás de la losa hay un tablero, el clic es para él.
      if (event.intersections.some((hit) => hit.object.userData?.panelKey)) return
      event.stopPropagation()
      if (event.delta > CLICK_SLOP) return
      onSelectFloor(floor.id)
    },
    onPointerOver: (event: ThreeEvent<PointerEvent>) => {
      if (event.intersections.some((hit) => hit.object.userData?.panelKey)) return
      setHoveredFloor(floor.id)
    },
    onPointerOut: () => setHoveredFloor((current) => (current === floor.id ? null : current)),
  })

  // ─── Teclado ──────────────────────────────────────────────────────────────
  const stepFloor = (step: 1 | -1) => {
    if (!walkFloor) return
    const next = neighborFloor(scene.floors, walkFloor.id, step)
    if (next) onWalkFloor(next.id)
  }
  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.altKey || event.metaKey || event.ctrlKey) return
    if (mode === 'recorrido') {
      if (WALK_KEYS.has(event.code)) {
        event.preventDefault()
        input.current.keys.add(event.code)
        redraw()
      } else if (event.code === 'PageUp' || event.code === 'PageDown') {
        event.preventDefault()
        stepFloor(event.code === 'PageUp' ? 1 : -1)
      }
      return
    }
    const orbit: Record<string, OrbitCommand> = {
      ArrowLeft: { kind: 'rotate', azimuth: 0.12, polar: 0 },
      ArrowRight: { kind: 'rotate', azimuth: -0.12, polar: 0 },
      ArrowUp: { kind: 'rotate', azimuth: 0, polar: -0.08 },
      ArrowDown: { kind: 'rotate', azimuth: 0, polar: 0.08 },
    }
    const command =
      orbit[event.key] ??
      (event.key === '+' || event.key === '=' ? { kind: 'zoom', factor: 0.85 } : event.key === '-' || event.key === '_' ? { kind: 'zoom', factor: 1.18 } : null)
    if (command) {
      event.preventDefault()
      commands.current.push(command as OrbitCommand)
      redraw()
    } else if (event.key === 'Home' || event.key === '0') {
      event.preventDefault()
      setResetCount((value) => value + 1)
    }
  }
  const releaseKeys = () => {
    input.current.keys.clear()
  }

  const floorName = (id: string) => scene.floorsById.get(id)?.name ?? id
  const cursor = hoveredKey || hoveredFloor ? 'pointer' : mode === 'recorrido' ? 'grab' : 'default'
  const groundSize = Math.max(scene.bounds.maxX - scene.bounds.minX, scene.bounds.maxZ - scene.bounds.minZ) * 0.9

  return (
    <div
      tabIndex={0}
      role="group"
      aria-label={ariaLabel}
      aria-describedby={hintId}
      className={cn(
        'relative h-full w-full overflow-hidden rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-primary/40',
        mode === 'recorrido' && 'touch-none'
      )}
      style={{ cursor }}
      onKeyDown={handleKeyDown}
      onKeyUp={(event) => input.current.keys.delete(event.code)}
      onBlur={releaseKeys}
      onPointerDown={(event) => {
        pointerDown.current = [event.clientX, event.clientY]
      }}
    >
      <Canvas
        flat
        frameloop="demand"
        dpr={[1, coarsePointer ? 1 : 1.5]}
        gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
        camera={{ fov: 45, near: 0.1, far: maxDistance * 8, position: initialPosition }}
        style={{ position: 'absolute', inset: 0 }}
        onCreated={({ gl, invalidate }) => {
          invalidateRef.current = invalidate
          gl.domElement.addEventListener('webglcontextlost', (event) => {
            event.preventDefault()
            onContextLost()
          })
        }}
        onPointerMissed={(event) => {
          const start = pointerDown.current
          if (start && Math.hypot(event.clientX - start[0], event.clientY - start[1]) > CLICK_SLOP) return
          onClear()
        }}
      >
        {/*
          Luz de cielo y una de sol. three.js usa luces físicas: una intensidad de π deja una
          cara de frente con su color tal cual; por eso estos valores rondan π.
        */}
        <hemisphereLight args={['#ffffff', '#ece9e1', 2]} />
        <directionalLight position={[60, 120, 45]} intensity={1.3} />
        <ambientLight intensity={mode === 'recorrido' ? 0.9 : 0.35} />
        <GroundPlane size={groundSize} />

        {visibleFloors.map((floor) => {
          const state = stateOf(floor)
          if (state === 'hidden') return null
          return (
            <group key={floor.id}>
              <FloorLayer
                floor={floor}
                settings={scene.settings}
                state={state}
                color={floorColors.get(floor.id) ?? SCENE_COLORS.slab}
                highlighted={floor.id === highlightedFloorId || floor.id === hoveredFloor}
                // En el recorrido la losa es el piso que se pisa: un clic ahí no abre nada.
                {...(walkFloor ? {} : floorHandlers(floor))}
              />
              {/* Sigla del piso en su esquina de adelante: solo el que se mira (la lista de pisos los nombra a todos) */}
              {mode === 'orbita' && (state === 'focus' || state === 'active' || floor.id === highlightedFloorId || floor.id === hoveredFloor) && (
                <Html position={[floor.bounds.minX, floor.elevation + 0.1, floor.bounds.maxZ]} zIndexRange={[30, 0]} style={{ pointerEvents: 'none' }}>
                  <span className="block -translate-x-full -translate-y-1/2 whitespace-nowrap rounded bg-primary px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums text-white shadow-soft">
                    {floor.tag} · {floor.name}
                  </span>
                </Html>
              )}
            </group>
          )
        })}

        {scene.feeders.map((feeder) => {
          const tone = feederTone(feeder.id, feeder.from, feeder.to)
          return tone ? <FeederLine key={feeder.id} feeder={feeder} tone={tone} /> : null
        })}
        {pulses.length > 0 && <EnergyPulses routes={pulses} color={SCENE_COLORS.brand} />}

        {scene.panels.map((panel) => {
          if (!visibleFloorIds.has(panel.floorId)) return null
          // Al aislar un piso, los tableros de los de abajo no se muestran (salvo los de la ruta de lo elegido).
          if (isolated && panel.floorId !== isolated.id && !routeKeys.has(panel.key)) return null
          const look = panelLooks.get(panel.key)
          if (!look) return null
          return (
            <PanelMarker
              key={panel.key}
              panel={panel}
              look={look}
              emphasis={emphasisOf(panel)}
              showLabel={labelled(panel)}
              floorName={floorName(panel.floorId)}
              {...panelHandlers(panel)}
            />
          )
        })}

        {walkFloor && grid && walkStartState ? (
          <WalkRig floor={walkFloor} grid={grid} start={walkStartState.spot} input={input} onMove={handleWalkerMove} />
        ) : (
          <OrbitRig focus={focus} commands={commands} reducedMotion={reducedMotion} maxDistance={maxDistance} />
        )}
      </Canvas>

      {/* Controles sobre el lienzo */}
      <div className="pointer-events-none absolute bottom-3 right-3 flex flex-col items-end gap-2">
        {walkFloor ? (
          <FloorStepper
            floorName={walkFloor.name}
            canUp={neighborFloor(scene.floors, walkFloor.id, 1) != null}
            canDown={neighborFloor(scene.floors, walkFloor.id, -1) != null}
            onUp={() => stepFloor(1)}
            onDown={() => stepFloor(-1)}
          />
        ) : (
          <OrbitButtons
            onRotate={(direction) => {
              commands.current.push({ kind: 'rotate', azimuth: 0.35 * direction, polar: 0 })
              redraw()
            }}
            onZoom={(factor) => {
              commands.current.push({ kind: 'zoom', factor })
              redraw()
            }}
            onReset={() => setResetCount((value) => value + 1)}
          />
        )}
      </div>
      {walkFloor && coarsePointer && (
        <div className="absolute bottom-4 left-4">
          <WalkJoystick
            onMove={(x, y) => {
              input.current.joystick = { x, y }
              redraw()
            }}
          />
        </div>
      )}
      <p id={hintId} className="sr-only">
        {mode === 'recorrido'
          ? 'Recorrido a pie: W, A, S y D o las flechas para caminar, arrastra para mirar, RePág y AvPág para cambiar de piso.'
          : 'Flechas para girar, + y − para acercar o alejar, Inicio para la vista general. Clic en un tablero para ver su detalle.'}
      </p>
    </div>
  )
}
