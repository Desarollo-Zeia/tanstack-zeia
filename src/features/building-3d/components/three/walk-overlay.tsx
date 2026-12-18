import { useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { ArrowDown, ArrowUp, Minus, Plus, RotateCcw, RotateCw, Scan } from 'lucide-react'
import { cn } from '@/lib/utils'

const ROUND_BUTTON =
  'flex h-9 w-9 items-center justify-center rounded-full border border-border/80 bg-white/95 text-text-secondary shadow-soft backdrop-blur transition-colors hover:border-primary/50 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 disabled:cursor-not-allowed disabled:opacity-40'

const JOYSTICK_RADIUS = 44

/**
 * Joystick de la pantalla táctil: arrastrar el centro mueve a la persona
 * (arriba = adelante). Se suelta y vuelve al medio. `onMove` recibe −1…1 en cada eje.
 */
export function WalkJoystick({ onMove }: { onMove: (x: number, y: number) => void }) {
  const base = useRef<HTMLDivElement>(null)
  const [knob, setKnob] = useState({ x: 0, y: 0 })

  const update = (event: ReactPointerEvent<HTMLDivElement>) => {
    const rect = base.current?.getBoundingClientRect()
    if (!rect) return
    let dx = event.clientX - (rect.left + rect.width / 2)
    let dy = event.clientY - (rect.top + rect.height / 2)
    const length = Math.hypot(dx, dy)
    if (length > JOYSTICK_RADIUS) {
      dx = (dx / length) * JOYSTICK_RADIUS
      dy = (dy / length) * JOYSTICK_RADIUS
    }
    setKnob({ x: dx, y: dy })
    onMove(dx / JOYSTICK_RADIUS, dy / JOYSTICK_RADIUS)
  }
  const release = () => {
    setKnob({ x: 0, y: 0 })
    onMove(0, 0)
  }

  return (
    <div
      ref={base}
      aria-hidden="true"
      className="pointer-events-auto relative h-28 w-28 touch-none rounded-full border border-border/80 bg-white/70 shadow-soft backdrop-blur"
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId)
        update(event)
      }}
      onPointerMove={(event) => {
        if (event.currentTarget.hasPointerCapture(event.pointerId)) update(event)
      }}
      onPointerUp={release}
      onPointerCancel={release}
    >
      <div
        className="absolute left-1/2 top-1/2 h-11 w-11 rounded-full bg-primary/85 shadow-medium"
        style={{ transform: `translate(calc(-50% + ${knob.x}px), calc(-50% + ${knob.y}px))` }}
      />
    </div>
  )
}

interface FloorStepperProps {
  floorName: string
  canUp: boolean
  canDown: boolean
  onUp: () => void
  onDown: () => void
}

/** Subir o bajar de piso durante el recorrido (también con RePág / AvPág). */
export function FloorStepper({ floorName, canUp, canDown, onUp, onDown }: FloorStepperProps) {
  return (
    <div className="pointer-events-auto flex items-center gap-1.5 rounded-full border border-border/80 bg-white/95 py-1 pl-3 pr-1 shadow-soft backdrop-blur">
      <span className="text-[12px] font-semibold text-foreground">{floorName}</span>
      <button type="button" className={cn(ROUND_BUTTON, 'h-7 w-7 border-0 shadow-none')} onClick={onDown} disabled={!canDown} aria-label="Bajar un piso" title="Bajar un piso (AvPág)">
        <ArrowDown className="h-3.5 w-3.5" />
      </button>
      <button type="button" className={cn(ROUND_BUTTON, 'h-7 w-7 border-0 shadow-none')} onClick={onUp} disabled={!canUp} aria-label="Subir un piso" title="Subir un piso (RePág)">
        <ArrowUp className="h-3.5 w-3.5" />
      </button>
    </div>
  )
}

interface OrbitButtonsProps {
  onRotate: (direction: 1 | -1) => void
  onZoom: (factor: number) => void
  onReset: () => void
}

/** Girar, acercar y volver a la vista general sin mouse (también con flechas, + y −, e Inicio). */
export function OrbitButtons({ onRotate, onZoom, onReset }: OrbitButtonsProps) {
  return (
    <div className="pointer-events-auto flex flex-col gap-1.5">
      <button type="button" className={ROUND_BUTTON} onClick={() => onZoom(0.8)} aria-label="Acercar" title="Acercar (+)">
        <Plus className="h-4 w-4" />
      </button>
      <button type="button" className={ROUND_BUTTON} onClick={() => onZoom(1.25)} aria-label="Alejar" title="Alejar (−)">
        <Minus className="h-4 w-4" />
      </button>
      <button type="button" className={ROUND_BUTTON} onClick={() => onRotate(1)} aria-label="Girar a la izquierda" title="Girar a la izquierda (←)">
        <RotateCcw className="h-4 w-4" />
      </button>
      <button type="button" className={ROUND_BUTTON} onClick={() => onRotate(-1)} aria-label="Girar a la derecha" title="Girar a la derecha (→)">
        <RotateCw className="h-4 w-4" />
      </button>
      <button type="button" className={ROUND_BUTTON} onClick={onReset} aria-label="Vista general" title="Vista general (Inicio)">
        <Scan className="h-4 w-4" />
      </button>
    </div>
  )
}
