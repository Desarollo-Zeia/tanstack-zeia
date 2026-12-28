import { useEffect, type RefObject } from 'react'
import { useReducedMotion } from '@/hooks/use-reduced-motion'

/** Altura de los ojos de Mira y Kai: a un 38 % del alto del avatar. */
const EYE_LINE = 0.38

type Pointer = { x: number; y: number } | null
type Listener = (pointer: Pointer) => void

/*
 * Una sola escucha del cursor para todos los avatares de la página: en cada
 * cuadro (requestAnimationFrame) se avisa a cada uno dónde está el cursor.
 */
const listeners = new Set<Listener>()
let pointer: Pointer = null
let frame = 0

function notify() {
  frame = 0
  listeners.forEach((listener) => listener(pointer))
}

function schedule() {
  if (!frame) frame = requestAnimationFrame(notify)
}

function handleMove(event: PointerEvent) {
  // Con el dedo no hay cursor que mirar.
  if (event.pointerType === 'touch') return
  pointer = { x: event.clientX, y: event.clientY }
  schedule()
}

/** El cursor salió de la ventana: vuelven a mirar al frente. */
function handleOut(event: PointerEvent) {
  if (event.relatedTarget) return
  pointer = null
  schedule()
}

function subscribe(listener: Listener) {
  if (listeners.size === 0) {
    window.addEventListener('pointermove', handleMove, { passive: true })
    document.addEventListener('pointerout', handleOut)
    // Al desplazar la página el avatar se mueve bajo el cursor: vuelven a apuntar.
    window.addEventListener('scroll', schedule, { capture: true, passive: true })
  }
  listeners.add(listener)
  listener(pointer)
  return () => {
    listeners.delete(listener)
    if (listeners.size > 0) return
    window.removeEventListener('pointermove', handleMove)
    document.removeEventListener('pointerout', handleOut)
    window.removeEventListener('scroll', schedule, { capture: true })
    cancelAnimationFrame(frame)
    frame = 0
  }
}

/**
 * El avatar mira al cursor: cada capa con `data-gaze` (los ojos, la cara) se
 * corre hacia el cursor hasta su máximo, en unidades del viewBox. Con el cursor
 * cerca mira poco; lejos, hasta el máximo. Queda quieto si está apagado (perfil
 * bloqueado) o si el sistema pide menos movimiento.
 */
export function useGaze(ref: RefObject<SVGSVGElement | null>, enabled: boolean) {
  const reducedMotion = useReducedMotion()

  useEffect(() => {
    const svg = ref.current
    if (!svg || !enabled || reducedMotion) return
    const layers = Array.from(svg.querySelectorAll<SVGGraphicsElement>('[data-gaze]'), (layer) => ({
      layer,
      max: Number(layer.getAttribute('data-gaze')),
    }))

    const unsubscribe = subscribe((current) => {
      let x = 0
      let y = 0
      const box = svg.getBoundingClientRect()
      if (current && box.width > 0) {
        const dx = current.x - (box.left + box.width / 2)
        const dy = current.y - (box.top + box.height * EYE_LINE)
        const distance = Math.hypot(dx, dy)
        if (distance > 0) {
          const reach = distance / (distance + box.width / 2)
          x = (dx / distance) * reach
          y = (dy / distance) * reach
        }
      }
      for (const { layer, max } of layers) {
        layer.style.transform = `translate(${(x * max).toFixed(2)}px, ${(y * max).toFixed(2)}px)`
      }
    })

    return () => {
      unsubscribe()
      for (const { layer } of layers) layer.style.transform = ''
    }
  }, [ref, enabled, reducedMotion])
}
