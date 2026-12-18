/** Lo que mueve a la persona en el recorrido: teclas apretadas y el joystick de la pantalla táctil (−1…1). */
export interface WalkInput {
  keys: Set<string>
  joystick: { x: number; y: number }
}

/** Teclas del recorrido (por `event.code`, igual en cualquier distribución de teclado). */
export const WALK_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight'])
