import { useCallback, useSyncExternalStore } from 'react'

/** Perfil de uso dentro de la misma cuenta: gerencia (visión general) o especialista (detalle técnico). */
export type Role = 'gerencia' | 'especialista'

export const ROLE_STORAGE_KEY = 'zeia-role'

export function isRole(value: string | null): value is Role {
  return value === 'gerencia' || value === 'especialista'
}

function readStoredRole(): Role | null {
  if (typeof window === 'undefined') return null
  const value = localStorage.getItem(ROLE_STORAGE_KEY)
  return isRole(value) ? value : null
}

const listeners = new Set<() => void>()

function emitChange() {
  listeners.forEach((listener) => listener())
}

export function subscribeToRole(callback: () => void) {
  listeners.add(callback)
  return () => {
    listeners.delete(callback)
  }
}

export function getRoleSnapshot(): Role | null {
  return readStoredRole()
}

export function useRole() {
  const role = useSyncExternalStore(subscribeToRole, getRoleSnapshot, () => null)

  const setRole = useCallback((next: Role) => {
    localStorage.setItem(ROLE_STORAGE_KEY, next)
    emitChange()
  }, [])

  return { role, setRole }
}
