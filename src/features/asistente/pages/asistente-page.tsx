import { useEffect, useRef, useState, type ChangeEvent, type FormEvent, type KeyboardEvent } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { AlertTriangle, Bot, Loader2, Mic, MicOff, RotateCcw, SendHorizontal, Sparkles } from 'lucide-react'
import { DashboardShell } from '@/features/dashboard/components/shell'
import { useAuth } from '@/features/auth/hooks/use-auth'
import { cn } from '@/lib/utils'
import { MAX_MESSAGE_LENGTH } from '../api/chat-api'
import { useChat, type ChatError, type ChatMessage } from '../hooks/use-chat'
import {
  appendDictation,
  useSpeechRecognition,
  type SpeechUnsupportedReason,
} from '../hooks/use-speech-recognition'
import { ChatChartView } from '../components/chat-chart'
import { ChatMarkdown } from '../components/chat-markdown'

/**
 * Dictado por voz: por defecto el texto queda en el input para revisarlo y enviarlo.
 * Con `VITE_ASSISTANT_DICTATION_AUTO_SEND=true` la pregunta se envía sola con el
 * primer resultado final.
 */
const DICTATION_AUTO_SEND = import.meta.env.VITE_ASSISTANT_DICTATION_AUTO_SEND === 'true'

const DICTATION_UNSUPPORTED: Record<SpeechUnsupportedReason, string> = {
  browser: 'Tu navegador no permite dictado por voz',
  insecure: 'El dictado por voz necesita HTTPS',
}

export function AsistentePage({ dictationAutoSend = DICTATION_AUTO_SEND }: { dictationAutoSend?: boolean }) {
  const chat = useChat()
  const { logout } = useAuth()
  const navigate = useNavigate()
  const [draft, setDraft] = useState('')
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const bottomRef = useRef<HTMLDivElement>(null)
  const speech = useSpeechRecognition({ onFinal: dictationAutoSend ? sendDictated : undefined })
  const { listening, stop: stopDictation, reset: resetDictation } = speech

  // 401 en cualquier llamada: la sesión del dashboard ya no sirve.
  const unauthorized = chat.error?.status === 401 || chat.meError?.status === 401
  useEffect(() => {
    if (!unauthorized) return
    resetDictation()
    logout()
    void navigate({ to: '/energia/login' })
  }, [unauthorized, logout, navigate, resetDictation])

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [chat.messages.length, chat.loading])

  useEffect(() => {
    if (!chat.loading) inputRef.current?.focus()
  }, [chat.loading])

  const forbidden = chat.meError?.status === 403 || chat.error?.status === 403
  const rateLimited = chat.error?.status === 429
  const disabled = chat.loading || forbidden || rateLimited

  // Lo dictado (y el parcial, mientras se habla) se agrega al final de lo escrito.
  const dictated = appendDictation(speech.transcript, speech.interim)
  const composed = dictated ? appendDictation(draft, dictated) : draft
  const dictationCut = dictated !== '' && composed.length > MAX_MESSAGE_LENGTH
  const value = dictationCut ? composed.slice(0, MAX_MESSAGE_LENGTH) : composed
  const tooLong = value.length > MAX_MESSAGE_LENGTH
  const micDisabled = !listening && (disabled || speech.blocked || value.length >= MAX_MESSAGE_LENGTH)
  const dictationNotice = listening || dictationCut || speech.error !== null

  // El micrófono se apaga si el texto llegó al límite o el input se deshabilita (p. ej. 403).
  useEffect(() => {
    if (listening && (dictationCut || disabled)) stopDictation()
  }, [listening, dictationCut, disabled, stopDictation])

  // Mientras se dicta, el final del texto queda a la vista aunque el input ya tenga scroll.
  useEffect(() => {
    const input = inputRef.current
    if (listening && input) input.scrollTop = input.scrollHeight
  }, [listening, value])

  function submit(text: string) {
    if (disabled || !text.trim() || text.length > MAX_MESSAGE_LENGTH) return
    // Apaga el micrófono y descarta lo que el navegador todavía no entregó.
    resetDictation()
    void chat.send(text)
    setDraft('')
  }

  // Auto-envío: la pregunta sale con el primer texto final. Con el asistente ocupado o
  // el texto sobre el límite, `submit` no la envía y queda en el input para revisarla.
  function sendDictated(transcript: string) {
    submit(appendDictation(draft, transcript))
  }

  function toggleDictation() {
    if (listening) {
      stopDictation()
      // Para revisar el texto y enviarlo con Enter.
      inputRef.current?.focus()
      return
    }
    // Lo dictado antes pasa a ser texto escrito; el dictado nuevo se agrega al final.
    setDraft(value)
    speech.start()
  }

  function newConversation() {
    // Lo que se ve en el input se queda; el micrófono se apaga.
    setDraft(value)
    resetDictation()
    chat.reset()
  }

  function onChange(e: ChangeEvent<HTMLTextAreaElement>) {
    setDraft(e.target.value)
    // Al editar, lo dictado ya es texto escrito y un aviso del dictado deja de servir.
    if (dictated || (speech.error && !speech.blocked)) resetDictation()
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    submit(value)
  }

  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault()
      submit(value)
    }
  }

  const nombre = chat.me?.user.nombre?.trim() || 'Usuario'
  const empresas = chat.me?.empresas.map((e) => e.name).join(', ')
  const empty = chat.messages.length === 0

  return (
    <DashboardShell>
      <div className="mx-auto flex min-h-full max-w-4xl flex-col">
        <header className="flex flex-wrap items-start justify-between gap-4 pb-4">
          <div>
            <h1 className="text-2xl font-bold text-text-primary">Asistente IA</h1>
            <p className="text-sm text-text-secondary">
              {chat.meLoading ? (
                <span className="inline-block h-4 w-48 animate-pulse rounded bg-muted align-middle" />
              ) : empresas ? (
                <>Datos de {empresas}</>
              ) : (
                'Pregunta por el consumo eléctrico de tu empresa'
              )}
            </p>
          </div>
          {!empty && (
            <button
              type="button"
              onClick={newConversation}
              disabled={chat.loading}
              className="btn-executive btn-executive-outline inline-flex items-center gap-2 px-3 py-2 text-sm disabled:opacity-50"
            >
              <RotateCcw className="h-4 w-4" />
              Nueva conversación
            </button>
          )}
        </header>

        <section className="flex-1 space-y-5 pb-4" aria-label="Conversación">
          {forbidden ? (
            <Notice icon={<AlertTriangle className="h-6 w-6" />} title="Tu usuario no tiene acceso al asistente">
              Pide a ZEIA que habilite el asistente para tu cuenta.
            </Notice>
          ) : empty ? (
            <Welcome
              nombre={nombre}
              loading={chat.meLoading}
              sugerencias={chat.me?.sugerencias ?? []}
              meError={chat.meError}
              onPick={submit}
              disabled={disabled}
            />
          ) : (
            chat.messages.map((m) => <MessageBubble key={m.id} message={m} />)
          )}

          <div aria-live="polite">
            {chat.loading && <Thinking />}
            {chat.error && !forbidden && chat.error.status !== 401 && (
              <ErrorBanner error={chat.error} canRetry={chat.canRetry} onRetry={chat.retry} onReset={newConversation} />
            )}
          </div>
          <div ref={bottomRef} />
        </section>

        <form
          onSubmit={onSubmit}
          className="sticky bottom-0 -mx-1 bg-background/95 px-1 pb-1 pt-2 backdrop-blur"
        >
          <div
            className={cn(
              'flex items-end gap-2 rounded-xl border bg-card p-2 shadow-soft focus-within:ring-2 focus-within:ring-primary/30',
              tooLong ? 'border-danger' : 'border-border',
            )}
          >
            <textarea
              ref={inputRef}
              value={value}
              onChange={onChange}
              onKeyDown={onKeyDown}
              disabled={disabled}
              readOnly={listening}
              rows={1}
              placeholder={
                rateLimited
                  ? 'Alcanzaste el límite de preguntas por hora'
                  : listening
                    ? 'Habla ahora: tu pregunta aparecerá aquí…'
                    : 'Escribe tu pregunta sobre el consumo…'
              }
              aria-label="Pregunta al asistente"
              className="max-h-40 min-h-[2.5rem] flex-1 resize-none bg-transparent px-2 py-2 text-sm text-foreground outline-none [field-sizing:content] placeholder:text-text-muted disabled:opacity-60"
            />
            {speech.supported && (
              <MicButton
                listening={listening}
                blocked={speech.blocked}
                disabled={micDisabled}
                onClick={toggleDictation}
              />
            )}
            {/* `p-0`: `btn-executive` trae px-6 (48 px), que en un botón de 40 px deja el ícono en 0 px. */}
            <button
              type="submit"
              disabled={disabled || !value.trim() || tooLong}
              aria-label="Enviar"
              className="btn-executive btn-executive-primary inline-flex h-10 w-10 shrink-0 items-center justify-center p-0 disabled:opacity-40"
            >
              {chat.loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <SendHorizontal className="h-4 w-4" />}
            </button>
          </div>
          <div className="flex items-start justify-between gap-3 px-2 pt-1 text-[11px] text-text-muted">
            <div className="min-w-0">
              <DictationStatus listening={listening} cut={dictationCut} error={speech.error?.message ?? null} />
              {!dictationNotice && (
                <p>
                  Enter para enviar · Shift+Enter para salto de línea
                  {speech.unsupportedReason && ` · ${DICTATION_UNSUPPORTED[speech.unsupportedReason]}`}
                </p>
              )}
            </div>
            <span className={cn('shrink-0 font-mono', tooLong && 'text-danger')}>
              {value.length}/{MAX_MESSAGE_LENGTH}
            </span>
          </div>
        </form>
      </div>
    </DashboardShell>
  )
}

function MicButton({
  listening,
  blocked,
  disabled,
  onClick,
}: {
  listening: boolean
  blocked: boolean
  disabled: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      // Botón de alternancia: el nombre no cambia, el estado lo dice `aria-pressed`.
      aria-label="Dictar por voz"
      aria-pressed={listening}
      title={blocked ? 'Micrófono bloqueado' : listening ? 'Detener' : 'Hablar'}
      className={cn(
        'inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border transition-colors duration-200 disabled:cursor-not-allowed disabled:opacity-40',
        listening
          ? 'dictation-pulse border-danger bg-danger text-white hover:bg-danger/90'
          : 'border-border text-text-secondary enabled:hover:border-primary enabled:hover:text-primary'
      )}
    >
      {listening || blocked ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
    </button>
  )
}

/** Siempre en el DOM (aunque vacío): así el lector de pantalla anuncia cada cambio. */
function DictationStatus({ listening, cut, error }: { listening: boolean; cut: boolean; error: string | null }) {
  return (
    <p aria-live="polite">
      {listening ? (
        <span className="inline-flex items-center gap-1.5 font-medium text-danger">
          <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-danger motion-safe:animate-pulse" />
          Escuchando…
        </span>
      ) : cut ? (
        <span className="text-warning">
          El dictado llegó al límite de {MAX_MESSAGE_LENGTH} caracteres: se cortó el resto.
        </span>
      ) : error ? (
        <span className="text-danger">{error}</span>
      ) : null}
    </p>
  )
}

function Welcome({
  nombre,
  loading,
  sugerencias,
  meError,
  onPick,
  disabled,
}: {
  nombre: string
  loading: boolean
  sugerencias: string[]
  meError: ChatError | null
  onPick: (text: string) => void
  disabled: boolean
}) {
  return (
    <div className="rounded-xl border border-border bg-card p-8 text-center shadow-soft">
      <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-primary-light text-primary">
        <Sparkles className="h-6 w-6" />
      </div>
      <h2 className="text-lg font-semibold text-foreground">
        {loading ? 'Hola' : `Hola, ${nombre}`}
      </h2>
      <p className="mx-auto mt-1 max-w-md text-sm text-text-secondary">
        Pregunta en tus palabras por consumo, costos, demanda o alertas. Las respuestas pueden tardar hasta 2 minutos.
      </p>
      {meError && meError.status !== 401 && meError.status !== 403 && (
        <p className="mt-4 text-sm text-warning">{meError.message}</p>
      )}
      {loading ? (
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-9 w-64 animate-pulse rounded-full bg-muted" />
          ))}
        </div>
      ) : (
        sugerencias.length > 0 && (
          <div className="mt-6 flex flex-wrap justify-center gap-2">
            {sugerencias.map((s) => (
              <button
                key={s}
                type="button"
                disabled={disabled}
                onClick={() => onPick(s)}
                className="rounded-full border border-border px-4 py-2 text-left text-sm text-text-secondary transition-colors hover:border-primary hover:text-primary disabled:opacity-50"
              >
                {s}
              </button>
            ))}
          </div>
        )
      )}
    </div>
  )
}

function MessageBubble({ message }: { message: ChatMessage }) {
  if (message.role === 'user') {
    return (
      <div className="flex justify-end">
        <div className="max-w-[80%] whitespace-pre-wrap rounded-2xl rounded-br-sm bg-primary px-4 py-2.5 text-sm text-white">
          {message.content}
        </div>
      </div>
    )
  }
  return (
    <div className="flex gap-3">
      <div className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary-light text-primary">
        <Bot className="h-4 w-4" />
      </div>
      <div className="min-w-0 flex-1 space-y-3">
        <div className="rounded-2xl rounded-tl-sm border border-border bg-card px-4 py-3 shadow-soft">
          <ChatMarkdown content={message.content} />
        </div>
        {message.charts?.map((chart, i) => <ChatChartView key={i} chart={chart} />)}
        {message.incomplete && (
          <p className="flex items-center gap-1.5 text-xs text-warning">
            <AlertTriangle className="h-3.5 w-3.5" />
            La respuesta puede estar incompleta; intenta reformular la pregunta.
          </p>
        )}
      </div>
    </div>
  )
}

function Thinking() {
  const [seconds, setSeconds] = useState(0)
  useEffect(() => {
    const t = setInterval(() => setSeconds((s) => s + 1), 1000)
    return () => clearInterval(t)
  }, [])
  return (
    <div className="flex items-center gap-3 text-sm text-text-secondary">
      <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary-light text-primary">
        <Loader2 className="h-4 w-4 animate-spin" />
      </div>
      <span>Analizando…</span>
      <span className="font-mono text-xs text-text-muted">{seconds} s</span>
    </div>
  )
}

function ErrorBanner({
  error,
  canRetry,
  onRetry,
  onReset,
}: {
  error: ChatError
  canRetry: boolean
  onRetry: () => void
  onReset: () => void
}) {
  const expired = error.status === 404
  const retryable = error.status === 0 || error.status === 502 || error.status === 503
  const message = expired
    ? 'La conversación venció.'
    : error.status === 503
      ? 'Servicio temporalmente no disponible.'
      : error.message
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-lg border border-danger/30 bg-danger/5 px-4 py-3 text-sm text-danger">
      <AlertTriangle className="h-4 w-4 shrink-0" />
      <span className="flex-1">{message}</span>
      {expired && (
        <button type="button" onClick={onReset} className="font-medium underline">
          Nueva conversación
        </button>
      )}
      {retryable && canRetry && (
        <button type="button" onClick={onRetry} className="font-medium underline">
          Reintentar
        </button>
      )}
    </div>
  )
}

function Notice({ icon, title, children }: { icon: React.ReactNode; title: string; children: React.ReactNode }) {
  return (
    <div className="flex min-h-[300px] flex-col items-center justify-center rounded-xl border border-border bg-card p-12 text-center text-text-muted">
      <div className="mb-3 text-warning">{icon}</div>
      <p className="font-medium text-foreground">{title}</p>
      <p className="mt-1 text-sm">{children}</p>
    </div>
  )
}
