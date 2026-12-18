import { useSyncExternalStore } from 'react'

const COARSE = '(pointer: coarse)'

function subscribe(changed: () => void): () => void {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return () => {}
  const query = window.matchMedia(COARSE)
  query.addEventListener('change', changed)
  return () => query.removeEventListener('change', changed)
}

/** Pantalla táctil (dedo en vez de mouse): joystick para caminar y menos resolución para el 3D. */
export function useCoarsePointer(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia(COARSE).matches,
    () => false
  )
}
