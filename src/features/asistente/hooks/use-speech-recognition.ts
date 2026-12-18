import { useCallback, useEffect, useRef, useState } from 'react'

/*
 * Dictado por voz con la Web Speech API.
 * - Chrome y Edge: `webkitSpeechRecognition` (el audio se procesa en los servidores de Google).
 * - Safari: con prefijo y a medias (corta la sesión en las pausas; a veces no marca el final).
 * - Firefox: no la tiene → `supported = false` y el botón no se muestra.
 * Solo funciona en HTTPS o localhost: en HTTP el navegador no da el micrófono.
 */

// TypeScript trae los eventos pero no el reconocedor (ni el prefijo webkit):
// tipos locales con lo que usa este hook.
interface RecognitionResult {
  readonly isFinal: boolean
  readonly length: number
  readonly [index: number]: { readonly transcript: string }
}

export interface RecognitionResultEvent {
  readonly results: ArrayLike<RecognitionResult>
}

export interface RecognitionErrorEvent {
  readonly error: string
}

export interface SpeechRecognitionLike {
  lang: string
  continuous: boolean
  interimResults: boolean
  maxAlternatives: number
  onresult: ((event: RecognitionResultEvent) => void) | null
  onerror: ((event: RecognitionErrorEvent) => void) | null
  onend: (() => void) | null
  start(): void
  stop(): void
  abort(): void
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionLike

type SpeechWindow = Window & {
  SpeechRecognition?: SpeechRecognitionConstructor
  webkitSpeechRecognition?: SpeechRecognitionConstructor
}

/** `browser`: el navegador no trae la API (Firefox). `insecure`: la página no está en HTTPS. */
export type SpeechUnsupportedReason = 'browser' | 'insecure'

export type SpeechStatus = 'idle' | 'listening' | 'error'

export type SpeechErrorCode = 'not-allowed' | 'audio-capture' | 'network' | 'language-not-supported' | 'unknown'

export interface SpeechError {
  code: SpeechErrorCode
  message: string
}

export interface UseSpeechRecognitionOptions {
  /** Idioma del reconocimiento (BCP 47). Por defecto, español de Perú. */
  lang?: string
  /** Llegó texto final nuevo: recibe todo el dictado final acumulado. */
  onFinal?: (transcript: string) => void
}

const ERROR_MESSAGES: Record<SpeechErrorCode, string> = {
  'not-allowed':
    'El navegador no tiene permiso para usar el micrófono. Actívalo en la configuración del sitio y recarga la página.',
  'audio-capture': 'No se encontró un micrófono. Conecta uno e intenta de nuevo.',
  network: 'No se pudo conectar con el servicio de dictado. Revisa tu conexión e intenta de nuevo.',
  'language-not-supported': 'Este navegador no reconoce el español para dictar.',
  unknown: 'No se pudo usar el dictado. Intenta de nuevo.',
}

/** `null`: el dictado termina sin aviso, porque no hubo voz (`no-speech`) o se canceló (`aborted`). */
function toSpeechError(error: string): SpeechError | null {
  switch (error) {
    case 'no-speech':
    case 'aborted':
      return null
    case 'not-allowed':
    case 'service-not-allowed':
      return { code: 'not-allowed', message: ERROR_MESSAGES['not-allowed'] }
    case 'audio-capture':
    case 'network':
    case 'language-not-supported':
      return { code: error, message: ERROR_MESSAGES[error] }
    default:
      return { code: 'unknown', message: ERROR_MESSAGES.unknown }
  }
}

function detectSupport(): {
  Recognition: SpeechRecognitionConstructor | null
  unsupportedReason: SpeechUnsupportedReason | null
} {
  if (typeof window === 'undefined') return { Recognition: null, unsupportedReason: 'browser' }
  const speechWindow = window as SpeechWindow
  const Recognition = speechWindow.SpeechRecognition ?? speechWindow.webkitSpeechRecognition ?? null
  if (!Recognition) return { Recognition: null, unsupportedReason: 'browser' }
  // En HTTP Chrome expone la API pero rechaza el micrófono (`not-allowed`) sin preguntar.
  if (window.isSecureContext === false) return { Recognition: null, unsupportedReason: 'insecure' }
  return { Recognition, unsupportedReason: null }
}

/**
 * Agrega texto dictado al final de otro, con un espacio entre los dos
 * (sin duplicarlo si el primero ya termina en espacio o salto de línea).
 */
export function appendDictation(text: string, dictated: string): string {
  const addition = dictated.trim()
  if (!addition) return text
  if (!text || /\s$/.test(text)) return text + addition
  return `${text} ${addition}`
}

/**
 * Un dictado: desde `start()` hasta que termina. Puede abarcar varias sesiones del
 * navegador, que vuelve a empezar la lista de resultados en cada una.
 */
interface Dictation {
  recognition: SpeechRecognitionLike
  /** Texto final de las sesiones anteriores. */
  committed: string
  final: string
  interim: string
  /** Hubo resultados en la sesión actual: la persona estaba hablando. */
  heard: boolean
  /** Lo detuvo la persona, hubo un error o no hubo voz: no se vuelve a escuchar solo. */
  stopped: boolean
  /** Último texto final avisado con `onFinal`. */
  reported: string
}

function detach(recognition: SpeechRecognitionLike) {
  recognition.onresult = null
  recognition.onerror = null
  recognition.onend = null
}

/**
 * Suelta un dictado: sin eventos (lo que llegue después no cuenta) y con el micrófono
 * apagado. Si se suelta desde `onFinal`, `stopped` evita que `end` lo vuelva a abrir.
 */
function release(dictation: Dictation | null) {
  if (!dictation) return
  dictation.stopped = true
  detach(dictation.recognition)
  try {
    dictation.recognition.abort()
  } catch {
    // Ya estaba apagado.
  }
}

export function useSpeechRecognition({ lang = 'es-PE', onFinal }: UseSpeechRecognitionOptions = {}) {
  const [{ Recognition, unsupportedReason }] = useState(detectSupport)
  const [listening, setListening] = useState(false)
  const [transcript, setTranscript] = useState('')
  const [interim, setInterim] = useState('')
  const [error, setError] = useState<SpeechError | null>(null)
  const dictationRef = useRef<Dictation | null>(null)
  const onFinalRef = useRef(onFinal)

  useEffect(() => {
    onFinalRef.current = onFinal
  })

  // Al desmontar, el micrófono se apaga y lo que falte por llegar se descarta.
  useEffect(
    () => () => {
      release(dictationRef.current)
      dictationRef.current = null
    },
    []
  )

  // El permiso denegado no cambia sin recargar la página: el dictado queda bloqueado.
  const blocked = error?.code === 'not-allowed'

  const start = useCallback(() => {
    if (!Recognition || blocked) return
    // Una sesión anterior que todavía se cierra (tras `stop`) se descarta.
    release(dictationRef.current)

    const recognition = new Recognition()
    recognition.lang = lang
    recognition.continuous = true
    recognition.interimResults = true
    recognition.maxAlternatives = 1

    const dictation: Dictation = {
      recognition,
      committed: '',
      final: '',
      interim: '',
      heard: false,
      stopped: false,
      reported: '',
    }
    dictationRef.current = dictation

    const publish = () => {
      const full = appendDictation(dictation.committed, dictation.final)
      setTranscript(full)
      setInterim(dictation.interim)
      if (full && full !== dictation.reported) {
        dictation.reported = full
        onFinalRef.current?.(full)
      }
    }

    recognition.onresult = (event) => {
      // Se rearma el texto de la sesión con toda la lista (no solo desde `resultIndex`):
      // un resultado que el navegador corrige o repite no se suma dos veces.
      const finals: string[] = []
      const interims: string[] = []
      for (let i = 0; i < event.results.length; i++) {
        const result = event.results[i]
        const text = result[0]?.transcript.trim()
        if (text) (result.isFinal ? finals : interims).push(text)
      }
      dictation.heard = true
      dictation.final = finals.join(' ')
      dictation.interim = interims.join(' ')
      publish()
    }

    recognition.onerror = (event) => {
      dictation.stopped = true
      setListening(false)
      const mapped = toSpeechError(event.error)
      if (mapped) setError(mapped)
    }

    recognition.onend = () => {
      // Se cierra la sesión: su texto final queda en el dictado, y también el parcial si el
      // navegador no llegó a marcarlo como final (pasa en Safari).
      dictation.committed = appendDictation(appendDictation(dictation.committed, dictation.final), dictation.interim)
      dictation.final = ''
      dictation.interim = ''
      publish()
      // Chrome corta el dictado continuo al rato y Safari en las pausas: si la persona
      // estaba hablando y no lo detuvo, se sigue escuchando. Una sesión sin voz lo termina.
      if (!dictation.stopped && dictation.heard) {
        dictation.heard = false
        try {
          recognition.start()
          return
        } catch {
          // No se pudo reanudar: termina como si se hubiera detenido.
        }
      }
      detach(recognition)
      if (dictationRef.current === dictation) dictationRef.current = null
      setListening(false)
    }

    setTranscript('')
    setInterim('')
    setError(null)
    try {
      recognition.start()
      setListening(true)
    } catch {
      detach(recognition)
      dictationRef.current = null
      setError({ code: 'unknown', message: ERROR_MESSAGES.unknown })
    }
  }, [Recognition, blocked, lang])

  const stop = useCallback(() => {
    const dictation = dictationRef.current
    if (!dictation) return
    dictation.stopped = true
    // El botón responde ya; los últimos resultados siguen llegando hasta `end`.
    setListening(false)
    try {
      dictation.recognition.stop()
    } catch {
      // Ya había terminado.
    }
  }, [])

  const reset = useCallback(() => {
    release(dictationRef.current)
    dictationRef.current = null
    setListening(false)
    setTranscript('')
    setInterim('')
    setError((current) => (current?.code === 'not-allowed' ? current : null))
  }, [])

  const status: SpeechStatus = listening ? 'listening' : error ? 'error' : 'idle'

  return {
    supported: Recognition !== null,
    unsupportedReason,
    status,
    listening,
    /** Texto final acumulado del dictado. */
    transcript,
    /** Texto parcial: lo que se está diciendo, todavía sin confirmar. */
    interim,
    error,
    blocked,
    start,
    stop,
    reset,
  }
}
