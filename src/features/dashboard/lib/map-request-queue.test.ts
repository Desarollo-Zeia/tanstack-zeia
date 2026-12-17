import { describe, expect, it } from 'vitest'
import { createRequestQueue } from './map-request-queue'

function deferred<T = void>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((r) => {
    resolve = r
  })
  return { promise, resolve }
}

const flush = () => new Promise((r) => setTimeout(r, 0))

describe('createRequestQueue', () => {
  it('no corre más pedidos a la vez que el límite', async () => {
    const queue = createRequestQueue(2)
    const gates = [deferred(), deferred(), deferred()]
    let running = 0
    let maxRunning = 0
    const tasks = gates.map((gate) =>
      queue.run('normal', async () => {
        running++
        maxRunning = Math.max(maxRunning, running)
        await gate.promise
        running--
      })
    )

    await flush()
    expect(queue.stats()).toEqual({ active: 2, waiting: 1 })
    gates.forEach((g) => g.resolve())
    await Promise.all(tasks)
    expect(maxRunning).toBe(2)
    expect(queue.stats()).toEqual({ active: 0, waiting: 0 })
  })

  it('atiende primero lo prioritario aunque haya llegado después', async () => {
    const queue = createRequestQueue(1)
    const order: string[] = []
    const blocker = deferred()
    const first = queue.run('low', async () => {
      await blocker.promise
      order.push('bloqueante')
    })
    const later = [
      queue.run('low', async () => {
        order.push('baja')
      }),
      queue.run('normal', async () => {
        order.push('normal')
      }),
      queue.run('high', async () => {
        order.push('alta')
      }),
    ]

    blocker.resolve()
    await Promise.all([first, ...later])
    expect(order).toEqual(['bloqueante', 'alta', 'normal', 'baja'])
  })

  it('un pedido cancelado mientras espera no se hace', async () => {
    const queue = createRequestQueue(1)
    const blocker = deferred()
    const busy = queue.run('normal', () => blocker.promise)
    const controller = new AbortController()
    let called = false
    const cancelled = queue.run(
      'normal',
      async () => {
        called = true
      },
      controller.signal
    )

    controller.abort()
    await expect(cancelled).rejects.toMatchObject({ name: 'AbortError' })
    blocker.resolve()
    await busy
    expect(called).toBe(false)
    expect(queue.stats()).toEqual({ active: 0, waiting: 0 })
  })

  it('un error no bloquea la cola', async () => {
    const queue = createRequestQueue(1)
    const failing = queue.run('normal', () => Promise.reject(new Error('HTTP 500')))
    const next = queue.run('normal', () => Promise.resolve('ok'))

    await expect(failing).rejects.toThrow('HTTP 500')
    await expect(next).resolves.toBe('ok')
  })
})
