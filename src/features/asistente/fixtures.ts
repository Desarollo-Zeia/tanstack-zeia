/**
 * Reconocimiento de voz falso para los tests (no se usa en la app): jsdom no trae la
 * Web Speech API. Cada `new` queda en `FakeSpeechRecognition.instances` y el test
 * dispara a mano los eventos del navegador (`emitResults`, `emitError`, `emitEnd`).
 */
import { vi } from 'vitest'
import type {
  RecognitionErrorEvent,
  RecognitionResultEvent,
  SpeechRecognitionLike,
} from './hooks/use-speech-recognition'

export interface FakeResult {
  transcript: string
  isFinal?: boolean
}

export class FakeSpeechRecognition implements SpeechRecognitionLike {
  static instances: FakeSpeechRecognition[] = []

  lang = ''
  continuous = false
  interimResults = false
  maxAlternatives = 0
  onresult: ((event: RecognitionResultEvent) => void) | null = null
  onerror: ((event: RecognitionErrorEvent) => void) | null = null
  onend: (() => void) | null = null
  start = vi.fn()
  stop = vi.fn()
  abort = vi.fn()

  constructor() {
    FakeSpeechRecognition.instances.push(this)
  }

  /** Entrega la lista completa de resultados de la sesión, como el navegador. */
  emitResults(results: FakeResult[]) {
    this.onresult?.({
      results: results.map(({ transcript, isFinal = false }) => Object.assign([{ transcript }], { isFinal })),
    })
  }

  emitError(error: string) {
    this.onerror?.({ error })
  }

  emitEnd() {
    this.onend?.()
  }
}

/** Pone el reconocedor falso en `window` (por defecto con el prefijo de Chrome). */
export function installFakeSpeechRecognition(
  name: 'SpeechRecognition' | 'webkitSpeechRecognition' = 'webkitSpeechRecognition'
) {
  FakeSpeechRecognition.instances = []
  vi.stubGlobal(name, FakeSpeechRecognition)
}

export function lastRecognition(): FakeSpeechRecognition {
  const instance = FakeSpeechRecognition.instances.at(-1)
  if (!instance) throw new Error('No se creó ningún reconocimiento de voz')
  return instance
}
