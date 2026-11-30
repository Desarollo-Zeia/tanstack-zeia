import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  cachedFetch,
  clearPersistentCache,
  composedRangeFetch,
  createMemoryStore,
  readPersistent,
  setPersistentStore,
  writePersistent,
} from './persistent-cache'

describe('persistent-cache', () => {
  beforeEach(() => {
    setPersistentStore(createMemoryStore())
  })

  afterEach(() => {
    vi.useRealTimers()
    setPersistentStore(null)
  })

  describe('cachedFetch', () => {
    it('pide una sola vez y después responde desde la caché', async () => {
      const fetcher = vi.fn().mockResolvedValue({ kwh: 12 })

      expect(await cachedFetch('consumo|1', 60_000, fetcher)).toEqual({ kwh: 12 })
      expect(await cachedFetch('consumo|1', 60_000, fetcher)).toEqual({ kwh: 12 })
      expect(fetcher).toHaveBeenCalledTimes(1)
    })

    it('vuelve a pedir cuando el dato venció', async () => {
      vi.useFakeTimers()
      vi.setSystemTime(new Date('2026-11-29T10:00:00'))
      const fetcher = vi.fn().mockResolvedValueOnce('viejo').mockResolvedValueOnce('nuevo')

      await cachedFetch('k', 1_000, fetcher)
      vi.setSystemTime(new Date('2026-11-29T10:00:02'))

      expect(await cachedFetch('k', 1_000, fetcher)).toBe('nuevo')
      expect(fetcher).toHaveBeenCalledTimes(2)
    })

    it('sin TTL no guarda nada (datos de hoy)', async () => {
      const fetcher = vi.fn().mockResolvedValue('hoy')

      await cachedFetch('hoy', null, fetcher)
      await cachedFetch('hoy', null, fetcher)

      expect(fetcher).toHaveBeenCalledTimes(2)
      expect(await readPersistent('hoy')).toBeUndefined()
    })

    it('si el pedido falla no guarda el error', async () => {
      const fetcher = vi.fn().mockRejectedValueOnce(new Error('HTTP 500')).mockResolvedValueOnce('ok')

      await expect(cachedFetch('k', 60_000, fetcher)).rejects.toThrow('HTTP 500')
      expect(await cachedFetch('k', 60_000, fetcher)).toBe('ok')
    })
  })

  describe('composedRangeFetch', () => {
    const sum = (a: number, b: number) => a + b

    it('sin nada guardado pide el rango completo', async () => {
      const fetchRange = vi.fn().mockResolvedValue(30)

      const result = await composedRangeFetch({
        namespace: 'consumo|67|39',
        start: '2026-11-01',
        end: '2026-11-26',
        ttlMs: 60_000,
        fetchRange,
        merge: sum,
      })

      expect(result).toBe(30)
      expect(fetchRange).toHaveBeenCalledWith('2026-11-01', '2026-11-26')
    })

    it('al día siguiente solo pide el día que falta y lo une', async () => {
      const fetchRange = vi.fn().mockResolvedValueOnce(30).mockResolvedValueOnce(2)
      const options = { namespace: 'consumo|67|39', start: '2026-11-01', ttlMs: 60_000, fetchRange, merge: sum }

      await composedRangeFetch({ ...options, end: '2026-11-26' })
      const result = await composedRangeFetch({ ...options, end: '2026-11-27' })

      expect(result).toBe(32)
      expect(fetchRange).toHaveBeenLastCalledWith('2026-11-27', '2026-11-27')
      // Ya guardado: la tercera vez no pide nada.
      expect(await composedRangeFetch({ ...options, end: '2026-11-27' })).toBe(32)
      expect(fetchRange).toHaveBeenCalledTimes(2)
    })

    it('cruza meses al calcular el día siguiente', async () => {
      const fetchRange = vi.fn().mockResolvedValueOnce(5).mockResolvedValueOnce(1)
      const options = { namespace: 'n', start: '2026-10-25', ttlMs: 60_000, fetchRange, merge: sum }

      await composedRangeFetch({ ...options, end: '2026-10-31' })
      await composedRangeFetch({ ...options, end: '2026-11-01' })

      expect(fetchRange).toHaveBeenLastCalledWith('2026-11-01', '2026-11-01')
    })

    it('no reutiliza rangos que empiezan en otra fecha', async () => {
      const fetchRange = vi.fn().mockResolvedValue(1)

      await composedRangeFetch({ namespace: 'n', start: '2026-11-01', end: '2026-11-10', ttlMs: 60_000, fetchRange, merge: sum })
      await composedRangeFetch({ namespace: 'n', start: '2026-11-02', end: '2026-11-10', ttlMs: 60_000, fetchRange, merge: sum })

      expect(fetchRange).toHaveBeenLastCalledWith('2026-11-02', '2026-11-10')
    })
  })

  it('clearPersistentCache borra todo (cambio de sesión)', async () => {
    await writePersistent('a', 1, 60_000)
    await clearPersistentCache()
    expect(await readPersistent('a')).toBeUndefined()
  })
})
