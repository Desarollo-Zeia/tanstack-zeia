/**
 * Cola de pedidos del Mapa de Red.
 *
 * Medido contra la API real: con 9 a 13 pedidos pesados a la vez el servidor
 * tarda 30 a 55 s en cada uno (hasta la lista de puntos, que sola tarda 0.3 s).
 * De pocos en pocos terminan antes. Por eso el mapa manda como máximo
 * `MAX_CONCURRENT_MAP_REQUESTS` a la vez y en orden de prioridad: primero lo que
 * se ve (el diagrama), después el detalle y al final lo que puede esperar.
 */

export type RequestPriority = 'high' | 'normal' | 'low'

/**
 * Carriles: los pedidos que el servidor resuelve muy lento (las alertas por
 * fase tardan 40 s o más) van por su propio carril y no le quitan cupo al
 * diagrama ni al detalle.
 */
export type RequestLane = 'main' | 'slow'

export const MAX_CONCURRENT_MAP_REQUESTS = 4
export const MAX_CONCURRENT_SLOW_REQUESTS = 2

const PRIORITIES: RequestPriority[] = ['high', 'normal', 'low']

interface QueuedTask {
  start: () => void
  cancel: () => void
}

function abortError(): Error {
  return new DOMException('Pedido cancelado', 'AbortError')
}

export interface RequestQueue {
  run<T>(priority: RequestPriority, task: () => Promise<T>, signal?: AbortSignal): Promise<T>
  /** Pedidos en curso y en espera (para tests). */
  stats(): { active: number; waiting: number }
}

export function createRequestQueue(maxConcurrent: number): RequestQueue {
  const waiting: Record<RequestPriority, QueuedTask[]> = { high: [], normal: [], low: [] }
  let active = 0

  const pump = () => {
    while (active < maxConcurrent) {
      const priority = PRIORITIES.find((p) => waiting[p].length > 0)
      if (!priority) return
      const task = waiting[priority].shift()!
      task.start()
    }
  }

  return {
    run<T>(priority: RequestPriority, task: () => Promise<T>, signal?: AbortSignal): Promise<T> {
      if (signal?.aborted) return Promise.reject(abortError())

      return new Promise<T>((resolve, reject) => {
        const onAbort = () => queued.cancel()
        const queued: QueuedTask = {
          start: () => {
            signal?.removeEventListener('abort', onAbort)
            active++
            // El cupo se libera antes de avisar el resultado: quien espera ya ve la cola al día.
            const settle = (finish: () => void) => {
              active--
              finish()
              pump()
            }
            task().then(
              (value) => settle(() => resolve(value)),
              (error: unknown) => settle(() => reject(error))
            )
          },
          // Cancelado mientras esperaba (p.ej. el usuario eligió otro punto): no se pide.
          cancel: () => {
            const list = waiting[priority]
            const index = list.indexOf(queued)
            if (index >= 0) list.splice(index, 1)
            reject(abortError())
          },
        }
        signal?.addEventListener('abort', onAbort, { once: true })
        waiting[priority].push(queued)
        pump()
      })
    },
    stats: () => ({ active, waiting: PRIORITIES.reduce((sum, p) => sum + waiting[p].length, 0) }),
  }
}

const lanes: Record<RequestLane, RequestQueue> = {
  main: createRequestQueue(MAX_CONCURRENT_MAP_REQUESTS),
  slow: createRequestQueue(MAX_CONCURRENT_SLOW_REQUESTS),
}

/** Pide a la API del mapa respetando el límite, la prioridad y el carril. */
export function scheduleMapRequest<T>(
  priority: RequestPriority,
  task: () => Promise<T>,
  signal?: AbortSignal,
  lane: RequestLane = 'main'
): Promise<T> {
  return lanes[lane].run(priority, task, signal)
}
