import { act, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { appendDictation, useSpeechRecognition } from './use-speech-recognition'
import { FakeSpeechRecognition, installFakeSpeechRecognition, lastRecognition } from '../fixtures'

function startDictation(options?: Parameters<typeof useSpeechRecognition>[0]) {
  installFakeSpeechRecognition()
  const hook = renderHook(() => useSpeechRecognition(options))
  act(() => hook.result.current.start())
  return { ...hook, recognition: lastRecognition() }
}

describe('appendDictation', () => {
  it('agrega el dictado al final, con un espacio', () => {
    expect(appendDictation('Consumo de', ' la sede central ')).toBe('Consumo de la sede central')
  })

  it('no duplica el espacio ni el salto de línea que ya estaban', () => {
    expect(appendDictation('Hola ', 'qué tal')).toBe('Hola qué tal')
    expect(appendDictation('Hola\n', 'qué tal')).toBe('Hola\nqué tal')
  })

  it('sin texto previo o sin dictado deja el otro como está', () => {
    expect(appendDictation('', ' hola ')).toBe('hola')
    expect(appendDictation('Hola', '   ')).toBe('Hola')
  })
})

describe('useSpeechRecognition', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('sin la API (Firefox) no hay soporte y start() no hace nada', () => {
    const { result } = renderHook(() => useSpeechRecognition())

    expect(result.current.supported).toBe(false)
    expect(result.current.unsupportedReason).toBe('browser')
    act(() => result.current.start())
    expect(result.current.status).toBe('idle')
  })

  it('en HTTP el navegador no da el micrófono: no se ofrece el dictado', () => {
    installFakeSpeechRecognition()
    vi.stubGlobal('isSecureContext', false)
    const { result } = renderHook(() => useSpeechRecognition())

    expect(result.current.supported).toBe(false)
    expect(result.current.unsupportedReason).toBe('insecure')
  })

  it('usa webkitSpeechRecognition en español de Perú, continuo y con resultados parciales', () => {
    const { result, recognition } = startDictation()

    expect(result.current.supported).toBe(true)
    expect(recognition).toMatchObject({ lang: 'es-PE', continuous: true, interimResults: true })
    expect(recognition.start).toHaveBeenCalledTimes(1)
    expect(result.current.status).toBe('listening')
    expect(result.current.listening).toBe(true)
  })

  it('prefiere SpeechRecognition sin prefijo si el navegador lo trae', () => {
    vi.stubGlobal('webkitSpeechRecognition', class {})
    installFakeSpeechRecognition('SpeechRecognition')
    const { result } = renderHook(() => useSpeechRecognition())

    act(() => result.current.start())
    expect(FakeSpeechRecognition.instances).toHaveLength(1)
  })

  it('guarda el texto parcial y acumula el final', () => {
    const { result, recognition } = startDictation()

    act(() => recognition.emitResults([{ transcript: 'cuánto consumió' }]))
    expect(result.current.interim).toBe('cuánto consumió')
    expect(result.current.transcript).toBe('')

    act(() =>
      recognition.emitResults([
        { transcript: 'cuánto consumió', isFinal: true },
        { transcript: ' la sede' },
      ])
    )
    expect(result.current.transcript).toBe('cuánto consumió')
    expect(result.current.interim).toBe('la sede')

    act(() =>
      recognition.emitResults([
        { transcript: 'cuánto consumió', isFinal: true },
        { transcript: ' la sede central', isFinal: true },
      ])
    )
    expect(result.current.transcript).toBe('cuánto consumió la sede central')
    expect(result.current.interim).toBe('')
  })

  it('stop() apaga el micrófono ya, recibe lo último que entrega el navegador y no vuelve a escuchar', () => {
    const { result, recognition } = startDictation()
    act(() => recognition.emitResults([{ transcript: 'hola', isFinal: true }, { transcript: 'mundo' }]))

    act(() => result.current.stop())
    expect(recognition.stop).toHaveBeenCalledTimes(1)
    expect(result.current.listening).toBe(false)

    act(() => {
      recognition.emitResults([
        { transcript: 'hola', isFinal: true },
        { transcript: 'mundo', isFinal: true },
      ])
      recognition.emitEnd()
    })
    expect(result.current.transcript).toBe('hola mundo')
    expect(result.current.status).toBe('idle')
    expect(recognition.start).toHaveBeenCalledTimes(1)
  })

  it('si el navegador corta la sesión mientras se habla, sigue escuchando sin perder el texto', () => {
    const { result, recognition } = startDictation()

    act(() => {
      recognition.emitResults([{ transcript: 'primera parte', isFinal: true }])
      recognition.emitEnd()
    })
    expect(recognition.start).toHaveBeenCalledTimes(2)
    expect(result.current.listening).toBe(true)

    // La sesión nueva empieza con la lista de resultados vacía.
    act(() => recognition.emitResults([{ transcript: 'segunda parte', isFinal: true }]))
    expect(result.current.transcript).toBe('primera parte segunda parte')

    act(() => recognition.emitEnd())
    expect(recognition.start).toHaveBeenCalledTimes(3)

    // Una sesión sin voz termina el dictado.
    act(() => recognition.emitEnd())
    expect(recognition.start).toHaveBeenCalledTimes(3)
    expect(result.current.listening).toBe(false)
    expect(result.current.transcript).toBe('primera parte segunda parte')
  })

  it('el parcial que el navegador no marcó como final (Safari) queda en el texto al terminar', () => {
    const { result, recognition } = startDictation()
    act(() => recognition.emitResults([{ transcript: 'consumo de hoy' }]))

    act(() => {
      result.current.stop()
      recognition.emitEnd()
    })
    expect(result.current.transcript).toBe('consumo de hoy')
    expect(result.current.interim).toBe('')
  })

  it.each(['no-speech', 'aborted'])('%s termina el dictado sin error', (code) => {
    const { result, recognition } = startDictation()

    act(() => {
      recognition.emitError(code)
      recognition.emitEnd()
    })
    expect(result.current.status).toBe('idle')
    expect(result.current.error).toBeNull()
    expect(recognition.start).toHaveBeenCalledTimes(1)
  })

  it.each(['not-allowed', 'service-not-allowed'])(
    '%s: mensaje claro y el micrófono queda bloqueado aunque se reinicie',
    (code) => {
      const { result, recognition } = startDictation()

      act(() => {
        recognition.emitError(code)
        recognition.emitEnd()
      })
      expect(result.current.status).toBe('error')
      expect(result.current.blocked).toBe(true)
      expect(result.current.error?.message).toMatch(/permiso para usar el micrófono/)

      act(() => result.current.start())
      act(() => result.current.reset())
      expect(FakeSpeechRecognition.instances).toHaveLength(1)
      expect(result.current.blocked).toBe(true)
    }
  )

  it('sin red avisa el error; al volver a empezar se limpia', () => {
    const { result, recognition } = startDictation()

    act(() => {
      recognition.emitError('network')
      recognition.emitEnd()
    })
    expect(result.current.status).toBe('error')
    expect(result.current.error).toMatchObject({ code: 'network' })
    expect(recognition.start).toHaveBeenCalledTimes(1)

    act(() => result.current.start())
    expect(result.current.error).toBeNull()
    expect(result.current.status).toBe('listening')
  })

  it('reset() apaga el micrófono, limpia el texto y descarta lo que llegue después', () => {
    const { result, recognition } = startDictation()
    act(() => recognition.emitResults([{ transcript: 'hola', isFinal: true }]))

    act(() => result.current.reset())
    expect(recognition.abort).toHaveBeenCalledTimes(1)
    expect(result.current.transcript).toBe('')
    expect(result.current.listening).toBe(false)

    act(() => recognition.emitResults([{ transcript: 'tarde', isFinal: true }]))
    expect(result.current.transcript).toBe('')
  })

  it('al desmontar apaga el micrófono', () => {
    const { unmount, recognition } = startDictation()

    unmount()
    expect(recognition.abort).toHaveBeenCalledTimes(1)
    expect(recognition.onresult).toBeNull()
    expect(recognition.onend).toBeNull()
  })

  it('onFinal recibe el dictado final acumulado, una vez por cada texto final nuevo', () => {
    const onFinal = vi.fn()
    const { recognition } = startDictation({ onFinal })

    act(() => recognition.emitResults([{ transcript: 'consumo' }]))
    expect(onFinal).not.toHaveBeenCalled()

    act(() => recognition.emitResults([{ transcript: 'consumo de ayer', isFinal: true }]))
    act(() => recognition.emitResults([{ transcript: 'consumo de ayer', isFinal: true }, { transcript: 'en' }]))
    expect(onFinal).toHaveBeenCalledTimes(1)
    expect(onFinal).toHaveBeenLastCalledWith('consumo de ayer')
  })
})
