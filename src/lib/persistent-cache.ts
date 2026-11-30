/**
 * Caché persistente del navegador (IndexedDB) para datos que ya no cambian:
 * días pasados de consumo, potencia y facturación. Al volver a una pantalla,
 * esa parte sale de aquí al instante y solo se pide al servidor lo nuevo.
 *
 * Es de mejor esfuerzo: si IndexedDB no está disponible (modo privado, tests)
 * o falla, todo funciona igual pidiendo los datos al servidor. Se borra en
 * cada inicio y cierre de sesión (`clearSessionCache`).
 */

export interface PersistentEntry {
  data: unknown
  expiresAt: number
}

export interface PersistentStore {
  get(key: string): Promise<PersistentEntry | undefined>
  set(key: string, entry: PersistentEntry): Promise<void>
  delete(key: string): Promise<void>
  /** Claves que empiezan con `prefix`, en orden alfabético. */
  keysWithPrefix(prefix: string): Promise<string[]>
  clear(): Promise<void>
}

const DB_NAME = 'zeia-cache'
const STORE_NAME = 'entries'
/** Cambiarla invalida todo lo guardado (p.ej. si cambia la forma de los datos). */
const KEY_VERSION = 'v1'

export function createMemoryStore(): PersistentStore {
  const map = new Map<string, PersistentEntry>()
  return {
    get: async (key) => map.get(key),
    set: async (key, entry) => {
      map.set(key, entry)
    },
    delete: async (key) => {
      map.delete(key)
    },
    keysWithPrefix: async (prefix) => [...map.keys()].filter((k) => k.startsWith(prefix)).sort(),
    clear: async () => {
      map.clear()
    },
  }
}

function request<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

function createIndexedDbStore(factory: IDBFactory): PersistentStore {
  let dbPromise: Promise<IDBDatabase> | null = null
  const open = () => {
    dbPromise ??= new Promise<IDBDatabase>((resolve, reject) => {
      const req = factory.open(DB_NAME, 1)
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains(STORE_NAME)) req.result.createObjectStore(STORE_NAME)
      }
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => reject(req.error)
    })
    return dbPromise
  }
  const store = async (mode: IDBTransactionMode) => (await open()).transaction(STORE_NAME, mode).objectStore(STORE_NAME)

  return {
    get: async (key) => (await request((await store('readonly')).get(key))) as PersistentEntry | undefined,
    set: async (key, entry) => {
      await request((await store('readwrite')).put(entry, key))
    },
    delete: async (key) => {
      await request((await store('readwrite')).delete(key))
    },
    keysWithPrefix: async (prefix) => {
      const keys = await request((await store('readonly')).getAllKeys(IDBKeyRange.bound(prefix, `${prefix}\uffff`)))
      return keys.map(String).sort()
    },
    clear: async () => {
      await request((await store('readwrite')).clear())
    },
  }
}

function defaultStore(): PersistentStore {
  if (typeof indexedDB === 'undefined') return createMemoryStore()
  try {
    return createIndexedDbStore(indexedDB)
  } catch {
    return createMemoryStore()
  }
}

let activeStore: PersistentStore | null = null
let cleanupDone = false

function getStore(): PersistentStore {
  activeStore ??= defaultStore()
  if (!cleanupDone) {
    cleanupDone = true
    void removeExpired(activeStore)
  }
  return activeStore
}

/** Solo para tests: usa un almacén en memoria (o el indicado). */
export function setPersistentStore(store: PersistentStore | null): void {
  activeStore = store
  cleanupDone = store != null
}

async function removeExpired(store: PersistentStore): Promise<void> {
  try {
    const now = Date.now()
    for (const key of await store.keysWithPrefix('')) {
      const entry = await store.get(key)
      if (!entry || entry.expiresAt <= now) await store.delete(key)
    }
  } catch {
    // Mejor esfuerzo: si falla, las entradas vencidas se ignoran al leerlas.
  }
}

function fullKey(key: string): string {
  return `${KEY_VERSION}|${key}`
}

export async function readPersistent<T>(key: string): Promise<T | undefined> {
  try {
    const entry = await getStore().get(fullKey(key))
    if (!entry) return undefined
    if (entry.expiresAt <= Date.now()) {
      void getStore().delete(fullKey(key)).catch(() => undefined)
      return undefined
    }
    return entry.data as T
  } catch {
    return undefined
  }
}

export async function writePersistent(key: string, data: unknown, ttlMs: number): Promise<void> {
  try {
    await getStore().set(fullKey(key), { data, expiresAt: Date.now() + ttlMs })
  } catch {
    // Sin espacio o sin IndexedDB: la próxima vez se vuelve a pedir.
  }
}

export async function clearPersistentCache(): Promise<void> {
  try {
    await getStore().clear()
  } catch {
    // Nada que borrar.
  }
}

/**
 * Lee de la caché o, si no está (o venció), llama a `fetcher` y guarda el
 * resultado por `ttlMs`. Con `ttlMs` null no se guarda nada (datos de hoy).
 */
export async function cachedFetch<T>(key: string, ttlMs: number | null, fetcher: () => Promise<T>): Promise<T> {
  if (ttlMs == null) return fetcher()
  const cached = await readPersistent<T>(key)
  if (cached !== undefined) return cached
  const data = await fetcher()
  await writePersistent(key, data, ttlMs)
  return data
}

// ─── Rangos que se pueden sumar ─────────────────────────────────────────────

function nextDayKey(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number)
  const next = new Date(y, m - 1, d + 1)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${next.getFullYear()}-${pad(next.getMonth() + 1)}-${pad(next.getDate())}`
}

export interface ComposedRangeOptions<T> {
  /** Identifica el dato (endpoint + ids); no incluye las fechas. */
  namespace: string
  /** Fechas YYYY-MM-DD, inclusivas. */
  start: string
  end: string
  ttlMs: number
  fetchRange: (start: string, end: string) => Promise<T>
  /** Une un rango con el que le sigue inmediatamente. */
  merge: (earlier: T, later: T) => T
}

/**
 * Para datos que se suman por días (consumo, potencia, cargos de energía):
 * si ya hay guardado un rango que empieza en `start` y termina antes de `end`,
 * solo se piden los días que faltan y se unen. Así "este mes" pide un día
 * nuevo por visita en vez del mes completo.
 */
export async function composedRangeFetch<T>({
  namespace,
  start,
  end,
  ttlMs,
  fetchRange,
  merge,
}: ComposedRangeOptions<T>): Promise<T> {
  const prefix = `${namespace}|${start}|`
  const key = (rangeEnd: string) => `${prefix}${rangeEnd}`

  let best: { end: string; data: T } | null = null
  try {
    const keys = await getStore().keysWithPrefix(fullKey(prefix))
    const ends = keys
      .map((k) => k.slice(fullKey(prefix).length))
      .filter((e) => /^\d{4}-\d{2}-\d{2}$/.test(e) && e <= end)
      .sort()
      .reverse()
    for (const candidate of ends) {
      const data = await readPersistent<T>(key(candidate))
      if (data !== undefined) {
        best = { end: candidate, data }
        break
      }
    }
  } catch {
    best = null
  }

  if (best && best.end === end) return best.data

  const data = best ? merge(best.data, await fetchRange(nextDayKey(best.end), end)) : await fetchRange(start, end)
  await writePersistent(key(end), data, ttlMs)
  // El rango corto queda contenido en el nuevo: no hace falta guardarlo dos veces.
  if (best) void getStore().delete(fullKey(key(best.end))).catch(() => undefined)
  return data
}
