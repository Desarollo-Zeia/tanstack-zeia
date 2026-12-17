import { useCallback, useRef, useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import {
  ChatApiError,
  dedupeCharts,
  fetchChatMe,
  resetChatSession,
  sendChatMessage,
  type ChatChart,
} from '../api/chat-api'

export interface ChatMessage {
  id: number
  role: 'user' | 'assistant'
  content: string
  charts?: ChatChart[]
  incomplete?: boolean
}

export interface ChatError {
  status: number
  message: string
}

function toChatError(error: unknown): ChatError {
  if (error instanceof ChatApiError) return { status: error.status, message: error.message }
  return { status: 0, message: 'Error inesperado.' }
}

/** Los 4xx no se reintentan: no cambian al reintentar y algunos consumen cuota. */
function retryMe(failureCount: number, error: unknown) {
  if (error instanceof ChatApiError && error.status >= 400 && error.status < 500) return false
  return failureCount < 1
}

export function useChat() {
  const me = useQuery({
    queryKey: ['asistente-me'],
    queryFn: fetchChatMe,
    staleTime: 5 * 60_000,
    retry: retryMe,
  })

  const [sessionId, setSessionId] = useState<string | null>(null)
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [error, setError] = useState<ChatError | null>(null)
  const [lastQuestion, setLastQuestion] = useState<string | null>(null)
  const nextId = useRef(1)

  const chat = useMutation({
    mutationFn: ({ message, session }: { message: string; session: string | null }) =>
      sendChatMessage(message, session),
    // Cada intento consume cuota y puede duplicar la pregunta: sin reintentos automáticos.
    retry: false,
  })

  const send = useCallback(
    async (raw: string) => {
      const message = raw.trim()
      if (!message || chat.isPending) return
      setError(null)
      setLastQuestion(message)
      setMessages((prev) => [...prev, { id: nextId.current++, role: 'user', content: message }])
      try {
        const res = await chat.mutateAsync({ message, session: sessionId })
        setSessionId(res.session_id)
        setLastQuestion(null)
        setMessages((prev) => [
          ...prev,
          {
            id: nextId.current++,
            role: 'assistant',
            content: res.answer ?? '',
            charts: dedupeCharts(res.charts),
            incomplete: res.error === 'incompleto',
          },
        ])
      } catch (e) {
        const err = toChatError(e)
        if (err.status === 404) setSessionId(null)
        setError(err)
      }
    },
    [chat, sessionId],
  )

  /** Reenvía la última pregunta que falló (sin duplicarla en el historial). */
  const retry = useCallback(() => {
    if (!lastQuestion) return
    setMessages((prev) => {
      const last = prev[prev.length - 1]
      return last?.role === 'user' && last.content === lastQuestion ? prev.slice(0, -1) : prev
    })
    void send(lastQuestion)
  }, [lastQuestion, send])

  const reset = useCallback(() => {
    if (sessionId) resetChatSession(sessionId).catch(() => undefined)
    setSessionId(null)
    setMessages([])
    setError(null)
    setLastQuestion(null)
  }, [sessionId])

  return {
    me: me.data ?? null,
    meLoading: me.isLoading,
    meError: me.error ? toChatError(me.error) : null,
    messages,
    loading: chat.isPending,
    error,
    canRetry: !!lastQuestion && !chat.isPending,
    send,
    retry,
    reset,
  }
}
