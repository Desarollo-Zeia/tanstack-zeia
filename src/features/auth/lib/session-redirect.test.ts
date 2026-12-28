import { describe, it, expect } from 'vitest'
import { isRedirect } from '@tanstack/react-router'
import {
  getAlertTokenFromRedirect,
  getSafeRedirect,
  requireEnergySession,
} from './session-redirect'

// El enlace «Revisar alerta» del correo, como llega: los ids entre comillas, como los escribe la app.
const ALERT_LINK =
  '/energia/dashboard/home?sede=%221%22&panel=%222%22&punto=%222%22&categoria=current&desde=2026-12-22&hasta=2026-12-22'

describe('getSafeRedirect', () => {
  it('devuelve la pantalla del dashboard con todos sus filtros', () => {
    expect(getSafeRedirect(ALERT_LINK)).toBe(ALERT_LINK)
    expect(getSafeRedirect('/energia/water/dashboard/panel?sede=3#detalle')).toBe(
      '/energia/water/dashboard/panel?sede=3#detalle'
    )
  })

  it.each([
    ['otro sitio', 'https://otro.com/energia/dashboard/home'],
    ['otro sitio sin protocolo', '//otro.com/energia/dashboard/home'],
    ['otro sitio con barra invertida', '/\\otro.com/energia/dashboard/home'],
    ['un javascript:', 'javascript:alert(1)'],
    ['el propio login', '/energia/login'],
    ['una ruta que sale del dashboard con ..', '/energia/dashboard/../login'],
    ['la ruta padre, que no es una pantalla', '/energia/dashboard'],
    ['una ruta que solo empieza igual', '/energia/dashboard-copia/home'],
    ['una ruta relativa', 'energia/dashboard/home'],
  ])('descarta %s', (_caso, value) => {
    expect(getSafeRedirect(value)).toBeUndefined()
  })

  it('descarta lo que no es texto', () => {
    expect(getSafeRedirect(undefined)).toBeUndefined()
    expect(getSafeRedirect(42)).toBeUndefined()
    expect(getSafeRedirect({ to: '/energia/dashboard/home' })).toBeUndefined()
  })
})

describe('getAlertTokenFromRedirect', () => {
  it('extrae el token alerta de la pantalla a la que se vuelve tras el login', () => {
    expect(
      getAlertTokenFromRedirect(
        `${ALERT_LINK}&alerta=energy%3A123%3Aabc`
      )
    ).toBe('energy:123:abc')
    expect(
      getAlertTokenFromRedirect('/energia/water/dashboard/home?alerta=water-token#fin')
    ).toBe('water-token')
  })

  it('devuelve undefined si no hay token o el destino no es local', () => {
    expect(getAlertTokenFromRedirect(ALERT_LINK)).toBeUndefined()
    expect(getAlertTokenFromRedirect(undefined)).toBeUndefined()
    expect(getAlertTokenFromRedirect('https://otro.com/energia/dashboard/home?alerta=x')).toBeUndefined()
    expect(getAlertTokenFromRedirect('/energia/dashboard/home?alerta=')).toBeUndefined()
  })
})

describe('requireEnergySession', () => {
  function thrownBy(fn: () => void): unknown {
    try {
      fn()
    } catch (error) {
      return error
    }
    return undefined
  }

  it('sin sesión manda al login con la dirección a la que debe volver', () => {
    const thrown = thrownBy(() => requireEnergySession({ location: { href: ALERT_LINK } }))

    expect(isRedirect(thrown)).toBe(true)
    expect((thrown as { options: unknown }).options).toMatchObject({
      to: '/energia/login',
      search: { redirect: ALERT_LINK },
    })
  })

  it('con sesión deja pasar', () => {
    localStorage.setItem('zeia-auth', JSON.stringify({ token: 'abc', user: { id: 1 } }))

    expect(thrownBy(() => requireEnergySession({ location: { href: ALERT_LINK } }))).toBeUndefined()
  })

  it('una sesión guardada sin token o dañada no cuenta', () => {
    localStorage.setItem('zeia-auth', JSON.stringify({ user: { id: 1 } }))
    expect(isRedirect(thrownBy(() => requireEnergySession({ location: { href: ALERT_LINK } })))).toBe(true)

    localStorage.setItem('zeia-auth', 'no-es-json{')
    expect(isRedirect(thrownBy(() => requireEnergySession({ location: { href: ALERT_LINK } })))).toBe(true)
  })
})
