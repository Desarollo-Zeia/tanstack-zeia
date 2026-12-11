/**
 * Cliente del Asistente IA (`zeia-ia/api_cliente.py`).
 * Usa el mismo token del login (`zeia-auth`), con el esquema `Token`.
 * Contrato: ver `README.md` en esta carpeta.
 */
const CHAT_API_URL: string =
  import.meta.env.VITE_CHAT_API_URL ?? 'http://127.0.0.1:8010/api/cliente'

const AUTH_STORAGE_KEY = 'zeia-auth'

/** Las respuestas tardan de 20 a 120 s: el contrato pide ≥ 180 s. */
export const CHAT_TIMEOUT_MS = 180_000
export const MAX_MESSAGE_LENGTH = 2000

export type ChartType = 'line' | 'bar' | 'area' | 'pie'

export interface ChartSeries {
  name: string
  data: (number | null)[]
}

export interface ChatChart {
  chart_type: ChartType
  title: string
  x: string[]
  series: ChartSeries[]
  y_unit: string
}

export interface ChatMe {
  user: { id: number; nombre: string }
  empresas: { id: number; name: string }[]
  sugerencias: string[]
}

export interface ChatResponse {
  session_id: string
  answer: string
  charts: ChatChart[]
  error: null | 'incompleto'
}

export class ChatApiError extends Error {
  readonly status: number
  constructor(status: number, message: string) {
    super(message)
    this.name = 'ChatApiError'
    this.status = status
  }
}

function getToken(): string | null {
  try {
    const stored = localStorage.getItem(AUTH_STORAGE_KEY)
    return stored ? (JSON.parse(stored).token ?? null) : null
  } catch {
    return null
  }
}

async function request<T>(path: string, init: RequestInit = {}, timeoutMs = CHAT_TIMEOUT_MS): Promise<T> {
  const token = getToken()
  if (!token) throw new ChatApiError(401, 'Sesión inválida o vencida.')

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const res = await fetch(`${CHAT_API_URL}${path}`, {
      ...init,
      signal: controller.signal,
      headers: {
        Authorization: `Token ${token}`,
        ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      },
    })
    const data = await res.json().catch(() => null)
    if (!res.ok) {
      throw new ChatApiError(res.status, data?.detail ?? `Error ${res.status}`)
    }
    return data as T
  } catch (error) {
    if (error instanceof ChatApiError) throw error
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw new ChatApiError(0, 'El asistente tardó demasiado. Intenta de nuevo.')
    }
    throw new ChatApiError(0, 'No se pudo conectar con el asistente.')
  } finally {
    clearTimeout(timer)
  }
}

export function fetchChatMe(): Promise<ChatMe> {
  return request<ChatMe>('/me', {}, 30_000)
}

export function sendChatMessage(message: string, sessionId?: string | null): Promise<ChatResponse> {
  return request<ChatResponse>('/chat', {
    method: 'POST',
    body: JSON.stringify({ message, session_id: sessionId ?? undefined }),
  })
}

export function resetChatSession(sessionId: string): Promise<{ ok: true }> {
  return request<{ ok: true }>('/reset', {
    method: 'POST',
    body: JSON.stringify({ session_id: sessionId }),
  }, 30_000)
}

/** Defensa por si el backend es anterior al dedup por contenido. */
export function dedupeCharts(charts: ChatChart[] | null | undefined): ChatChart[] {
  const seen = new Set<string>()
  return (charts ?? []).filter((chart) => {
    const key = JSON.stringify(chart)
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}
