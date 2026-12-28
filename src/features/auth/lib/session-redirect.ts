import { redirect } from '@tanstack/react-router'
import { hasStoredSession } from '@/features/auth/hooks/use-auth'

/**
 * Pantallas que piden la sesión de energía (sus `route.tsx` usan `requireEnergySession`).
 * Sin sesión se va al login con la dirección en `?redirect=` y, al entrar, se vuelve a
 * ella con sus filtros: p. ej. el botón «Revisar alerta» del correo de alertas.
 */
const PROTECTED_PATHS = ['/energia/dashboard', '/energia/water/dashboard']

// Origen ficticio (.invalid está reservado para esto) para leer la dirección sin depender
// de `window`: lo que salga de él (https://otro.com, //otro.com, javascript:…) se descarta.
const LOCAL_ORIGIN = 'https://zeia.invalid'

/**
 * La dirección a la que se vuelve tras el login, solo si es una pantalla protegida de la
 * plataforma. Cualquier otra cosa da `undefined`: el login no puede llevar a otro sitio.
 */
export function getSafeRedirect(value: unknown): string | undefined {
  if (typeof value !== 'string' || !value.startsWith('/')) return undefined
  let url: URL
  try {
    url = new URL(value, LOCAL_ORIGIN)
  } catch {
    return undefined
  }
  if (url.origin !== LOCAL_ORIGIN) return undefined
  // `URL` ya resolvió los «..»: /energia/dashboard/../login queda en /energia/login y no pasa.
  if (!PROTECTED_PATHS.some((path) => url.pathname.startsWith(`${path}/`))) return undefined
  return `${url.pathname}${url.search}${url.hash}`
}

/**
 * Token firmado de la alerta que viaja en la pantalla a la que se vuelve tras el login.
 * El enlace del correo lo trae como `?alerta=...`; si no existe, devuelve `undefined`.
 */
export function getAlertTokenFromRedirect(redirect: string | undefined): string | undefined {
  if (!redirect) return undefined
  try {
    const url = new URL(redirect, LOCAL_ORIGIN)
    if (url.origin !== LOCAL_ORIGIN) return undefined
    return url.searchParams.get('alerta') || undefined
  } catch {
    return undefined
  }
}

/**
 * `beforeLoad` de las pantallas protegidas: sin sesión, al login, que vuelve aquí al entrar.
 * Corre antes de dibujar la página, así no se ve la pantalla vacía ni se piden datos sin token.
 */
export function requireEnergySession({ location }: { location: { href: string } }): void {
  if (hasStoredSession()) return
  throw redirect({ to: '/energia/login', search: { redirect: location.href } })
}
