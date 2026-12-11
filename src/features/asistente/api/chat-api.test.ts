import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ChatApiError, dedupeCharts, sendChatMessage, type ChatChart } from './chat-api'

describe('chat-api', () => {
  beforeEach(() => {
    localStorage.setItem('zeia-auth', JSON.stringify({ token: 'abc', user: {} }))
  })
  afterEach(() => {
    localStorage.clear()
    vi.restoreAllMocks()
  })

  it('envía el token con el esquema Token y el session_id', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ session_id: 's1', answer: 'ok', charts: [], error: null }), { status: 200 }),
    )
    const res = await sendChatMessage('hola', 's0')
    expect(res.session_id).toBe('s1')
    const [url, init] = fetchMock.mock.calls[0]
    expect(String(url)).toMatch(/\/chat$/)
    expect((init?.headers as Record<string, string>).Authorization).toBe('Token abc')
    expect(JSON.parse(String(init?.body))).toEqual({ message: 'hola', session_id: 's0' })
  })

  it('convierte el detail del backend en ChatApiError con su status', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ detail: 'Conversación no encontrada o vencida.' }), { status: 404 }),
    )
    await expect(sendChatMessage('hola', 'x')).rejects.toEqual(
      new ChatApiError(404, 'Conversación no encontrada o vencida.'),
    )
  })

  it('sin token responde 401 sin llamar a la red', async () => {
    localStorage.clear()
    const fetchMock = vi.spyOn(globalThis, 'fetch')
    await expect(sendChatMessage('hola')).rejects.toMatchObject({ status: 401 })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('quita gráficos idénticos', () => {
    const chart: ChatChart = { chart_type: 'pie', title: 'T', x: ['a'], series: [{ name: 'kWh', data: [1] }], y_unit: 'kWh' }
    expect(dedupeCharts([chart, { ...chart }, { ...chart, title: 'U' }])).toHaveLength(2)
  })
})
