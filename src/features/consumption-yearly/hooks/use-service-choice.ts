import { useState } from 'react'
import type { Resource } from '../types'

/**
 * El servicio (luz o agua) que muestra una tarjeta con su selector «Luz | Agua».
 * Mientras no se elija otro en la tarjeta, sigue al recurso del header (Energía o
 * Agua); si el elegido no está (p. ej. falló su carga), muestra el primero que haya.
 * Es estado de la tarjeta: no cambia lo que muestran las demás.
 */
export function useServiceChoice(available: Resource[], preferred: Resource) {
  const [picked, setPicked] = useState<Resource | null>(null)
  const active = [picked, preferred].find((r): r is Resource => r != null && available.includes(r)) ?? available[0] ?? null
  return [active, setPicked] as const
}
