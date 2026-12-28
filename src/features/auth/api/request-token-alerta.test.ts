import { describe, it, expect, vi, afterEach } from 'vitest'
import { requestToken } from './request-token'

describe('requestToken — envío del token de alerta', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('envía alerta en el body cuando viene del enlace de una alerta', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({ token: 'tok', user: { id: 1, email: 'a@b.com' } }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    )

    await requestToken({
      email: 'a@b.com',
      password: 'secreta',
      alerta: 'token-firmado',
    })

    const [, init] = fetchMock.mock.calls[0]
    expect(JSON.parse(String(init?.body))).toEqual({
      email: 'a@b.com',
      password: 'secreta',
      alerta: 'token-firmado',
    })
  })

  it('no incluye alerta si no existe', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({ token: 'tok', user: { id: 1, email: 'a@b.com' } }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    )

    await requestToken({ email: 'a@b.com', password: 'secreta' })

    const [, init] = fetchMock.mock.calls[0]
    expect(JSON.parse(String(init?.body))).toEqual({
      email: 'a@b.com',
      password: 'secreta',
    })
  })
})
