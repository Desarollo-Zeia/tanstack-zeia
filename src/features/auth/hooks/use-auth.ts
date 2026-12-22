import { useCallback, useState } from 'react'
import type { AuthResponse, User } from '@/features/auth/types'
import { clearSessionCache } from '@/lib/query-client'
import { ROLE_STORAGE_KEY } from './use-role'

const AUTH_STORAGE_KEY = 'zeia-auth'
const RESOURCE_STORAGE_KEY = 'zeia-resource'

interface AuthState {
  token: string
  user: User
  // Flag por usuario del login (ausente en sesiones antiguas = sin acceso).
  maxdemand: boolean
}

function getStoredAuth(): AuthState | null {
  if (typeof window === 'undefined') return null
  const stored = localStorage.getItem(AUTH_STORAGE_KEY)
  if (!stored) return null
  try {
    return JSON.parse(stored) as AuthState
  } catch {
    return null
  }
}

/** Si hay una sesión guardada. Para los guards de las rutas (`beforeLoad`), fuera de React. */
export function hasStoredSession(): boolean {
  return !!getStoredAuth()?.token
}

export function useAuth() {
  const [auth, setAuthState] = useState<AuthState | null>(getStoredAuth)

  const setAuth = useCallback((data: AuthResponse) => {
    // Limpia el caché ANTES de guardar la nueva sesión: las queryKeys no
    // incluyen al usuario, así los datos del usuario anterior quedarían
    // "pegados" (sedes, paneles, puntos) hasta que expire el staleTime.
    clearSessionCache()
    // El recurso activo (energy/water) puede no existir para el nuevo usuario.
    localStorage.removeItem(RESOURCE_STORAGE_KEY)
    // El perfil se elige en cada login (dos tarjetas: gerencia o especialista).
    localStorage.removeItem(ROLE_STORAGE_KEY)
    const state: AuthState = {
      token: data.token,
      user: data.user,
      maxdemand: data.maxdemand ?? false,
    }
    localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(state))
    setAuthState(state)
  }, [])

  const logout = useCallback(() => {
    clearSessionCache()
    localStorage.removeItem(AUTH_STORAGE_KEY)
    localStorage.removeItem(RESOURCE_STORAGE_KEY)
    localStorage.removeItem(ROLE_STORAGE_KEY)
    setAuthState(null)
  }, [])

  return {
    token: auth?.token ?? null,
    user: auth?.user ?? null,
    maxdemand: auth?.maxdemand ?? false,
    isAuthenticated: !!auth?.token,
    setAuth,
    logout,
  }
}
