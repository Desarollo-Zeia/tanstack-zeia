import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest'
import type { ReactNode } from 'react'
import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { AsistentePage } from './asistente-page'
import * as chatApi from '../api/chat-api'
import { installFakeSpeechRecognition, lastRecognition } from '../fixtures'

const { navigate } = vi.hoisted(() => ({ navigate: vi.fn() }))

vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => navigate,
}))

// El header y el sidebar no son parte de esta prueba.
vi.mock('@/features/dashboard/components/shell', () => ({
  DashboardShell: ({ children }: { children: ReactNode }) => <>{children}</>,
}))

// Espera el saludo: así la respuesta de /me no llega fuera de act().
async function renderPage(props: { dictationAutoSend?: boolean } = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  const view = render(
    <QueryClientProvider client={client}>
      <AsistentePage {...props} />
    </QueryClientProvider>
  )
  await screen.findByText('Hola, Ana')
  return view
}

const input = () => screen.getByRole('textbox', { name: 'Pregunta al asistente' })
const micButton = () => screen.getByRole('button', { name: 'Dictar por voz' })

describe('AsistentePage: dictado por voz', () => {
  let send: MockInstance<typeof chatApi.sendChatMessage>

  beforeEach(() => {
    // jsdom no implementa scrollIntoView (la conversación baja sola al último mensaje).
    Element.prototype.scrollIntoView = vi.fn()
    vi.spyOn(chatApi, 'fetchChatMe').mockResolvedValue({
      user: { id: 1, nombre: 'Ana' },
      empresas: [{ id: 1, name: 'Zeia' }],
      sugerencias: [],
    })
    vi.spyOn(chatApi, 'resetChatSession').mockResolvedValue({ ok: true })
    send = vi
      .spyOn(chatApi, 'sendChatMessage')
      .mockResolvedValue({ session_id: 's1', answer: 'Respuesta del asistente', charts: [], error: null })
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('sin dictado en el navegador no muestra el micrófono y lo avisa', async () => {
    await renderPage()

    expect(screen.queryByRole('button', { name: 'Dictar por voz' })).not.toBeInTheDocument()
    expect(screen.getByText(/Tu navegador no permite dictado por voz/)).toBeInTheDocument()
  })

  it('lo dictado llena el input, queda para revisarlo y se envía con ese texto', async () => {
    installFakeSpeechRecognition()
    const user = userEvent.setup()
    await renderPage()
    expect(micButton()).toHaveAttribute('aria-pressed', 'false')
    expect(micButton()).toHaveAttribute('title', 'Hablar')

    await user.click(micButton())
    const recognition = lastRecognition()
    expect(micButton()).toHaveAttribute('aria-pressed', 'true')
    expect(micButton()).toHaveAttribute('title', 'Detener')
    expect(screen.getByText('Escuchando…')).toBeInTheDocument()

    // El parcial se ve en el input mientras se habla.
    act(() => recognition.emitResults([{ transcript: 'cuánto consumió' }]))
    expect(input()).toHaveValue('cuánto consumió')

    act(() => recognition.emitResults([{ transcript: 'cuánto consumió la sede central', isFinal: true }]))
    await user.click(micButton())
    expect(recognition.stop).toHaveBeenCalledTimes(1)
    act(() => recognition.emitEnd())

    expect(micButton()).toHaveAttribute('aria-pressed', 'false')
    expect(screen.queryByText('Escuchando…')).not.toBeInTheDocument()
    expect(input()).toHaveValue('cuánto consumió la sede central')
    expect(send).not.toHaveBeenCalled()

    await user.click(screen.getByRole('button', { name: 'Enviar' }))
    expect(send).toHaveBeenCalledWith('cuánto consumió la sede central', null)
    expect(await screen.findByText('Respuesta del asistente')).toBeInTheDocument()
    expect(input()).toHaveValue('')
  })

  it('agrega el dictado al final de lo escrito y después se puede seguir editando', async () => {
    installFakeSpeechRecognition()
    const user = userEvent.setup()
    await renderPage()

    await user.type(input(), 'Consumo de')
    await user.click(micButton())
    const recognition = lastRecognition()
    act(() => recognition.emitResults([{ transcript: 'la sede central', isFinal: true }]))
    await user.click(micButton())
    act(() => recognition.emitEnd())
    expect(input()).toHaveValue('Consumo de la sede central')

    await user.type(input(), '?')
    expect(input()).toHaveValue('Consumo de la sede central?')
  })

  it('enviar mientras escucha apaga el micrófono y envía lo que se ve', async () => {
    installFakeSpeechRecognition()
    const user = userEvent.setup()
    await renderPage()

    await user.click(micButton())
    const recognition = lastRecognition()
    act(() => recognition.emitResults([{ transcript: 'alertas de hoy' }]))
    await user.click(screen.getByRole('button', { name: 'Enviar' }))

    expect(recognition.abort).toHaveBeenCalledTimes(1)
    expect(micButton()).toHaveAttribute('aria-pressed', 'false')
    expect(await screen.findByText('Respuesta del asistente')).toBeInTheDocument()
    expect(send).toHaveBeenCalledWith('alertas de hoy', null)
  })

  it('«Nueva conversación» apaga el micrófono y deja lo dictado en el input', async () => {
    installFakeSpeechRecognition()
    const user = userEvent.setup()
    await renderPage()
    await user.type(input(), 'Hola{Enter}')
    await screen.findByText('Respuesta del asistente')

    await user.click(micButton())
    const recognition = lastRecognition()
    act(() => recognition.emitResults([{ transcript: 'potencia máxima', isFinal: true }]))
    await user.click(screen.getByRole('button', { name: /Nueva conversación/ }))

    expect(recognition.abort).toHaveBeenCalledTimes(1)
    expect(micButton()).toHaveAttribute('aria-pressed', 'false')
    expect(input()).toHaveValue('potencia máxima')
  })

  it('con el permiso denegado explica qué pasó y deshabilita el micrófono', async () => {
    installFakeSpeechRecognition()
    const user = userEvent.setup()
    await renderPage()

    await user.click(micButton())
    const recognition = lastRecognition()
    act(() => {
      recognition.emitError('not-allowed')
      recognition.emitEnd()
    })

    expect(screen.getByText(/no tiene permiso para usar el micrófono/)).toBeInTheDocument()
    expect(micButton()).toBeDisabled()
    expect(micButton()).toHaveAttribute('title', 'Micrófono bloqueado')
  })

  it('sin voz termina en silencio, sin mensaje de error', async () => {
    installFakeSpeechRecognition()
    const user = userEvent.setup()
    await renderPage()

    await user.click(micButton())
    const recognition = lastRecognition()
    act(() => {
      recognition.emitError('no-speech')
      recognition.emitEnd()
    })

    expect(micButton()).toHaveAttribute('aria-pressed', 'false')
    expect(micButton()).toBeEnabled()
    expect(screen.getByText(/Enter para enviar/)).toBeInTheDocument()
  })

  it('si el dictado pasa de 2000 caracteres lo corta, avisa y apaga el micrófono', async () => {
    installFakeSpeechRecognition()
    const user = userEvent.setup()
    await renderPage()

    await user.click(micButton())
    const recognition = lastRecognition()
    act(() => recognition.emitResults([{ transcript: 'consumo '.repeat(300), isFinal: true }]))

    expect(input()).toHaveValue('consumo '.repeat(300).slice(0, chatApi.MAX_MESSAGE_LENGTH))
    expect(screen.getByText(/llegó al límite de 2000 caracteres/)).toBeInTheDocument()
    expect(screen.getByText('2000/2000')).toBeInTheDocument()
    expect(recognition.stop).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('button', { name: 'Enviar' })).toBeEnabled()
  })

  it('con auto-envío, el primer resultado final se envía solo', async () => {
    installFakeSpeechRecognition()
    const user = userEvent.setup()
    await renderPage({ dictationAutoSend: true })

    await user.click(micButton())
    const recognition = lastRecognition()
    act(() => recognition.emitResults([{ transcript: 'consumo' }]))
    expect(send).not.toHaveBeenCalled()

    act(() => recognition.emitResults([{ transcript: 'consumo de ayer', isFinal: true }]))
    expect(recognition.abort).toHaveBeenCalledTimes(1)
    expect(await screen.findByText('Respuesta del asistente')).toBeInTheDocument()
    expect(send).toHaveBeenCalledWith('consumo de ayer', null)
  })
})
