// The sync settings, where the service worker can read them too. The page keeps them in localStorage, which a worker
// doesn't have, so every change is mirrored into a small IndexedDB of its own (no Dexie schema change, so the notes
// database stays as it is). Used by the page (runner.ts) and by the worker's sync round (background.ts).
// No imports: the worker's bundle takes this file as it is.

export const META_DB = 'lodoc-sync-meta'
export const META_STORE = 'kv'
export const CONFIG_META_KEY = 'config'
export const RUNS_META_KEY = 'background-runs'

/** The server and database a sync state belongs to (db-store.ts setSyncTarget) */
export const targetOf = (config: { url: string; db: string }) => `${config.url.trim().replace(/\/+$/, '')}/${config.db.trim()}`

export interface BackgroundRun {
  /** What woke the worker: Background Sync ('sync', the network came back) or Periodic Background Sync ('periodic') */
  kind: 'sync' | 'periodic'
  at: number
  ok: boolean
  /** Records brought here from the server, and sent to it */
  pulled?: number
  pushed?: number
  error?: string
}

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(META_DB, 1)
    request.onupgradeneeded = () => request.result.createObjectStore(META_STORE)
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

async function run<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open()
  try {
    return await new Promise<T>((resolve, reject) => {
      const request = work(db.transaction(META_STORE, mode).objectStore(META_STORE))
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
  } finally {
    db.close()
  }
}

export const getMeta = <T>(key: string) => run<T | undefined>('readonly', (store) => store.get(key))
export const setMeta = (key: string, value: unknown) => run('readwrite', (store) => store.put(value, key)).then(() => undefined)
export const deleteMeta = (key: string) => run('readwrite', (store) => store.delete(key)).then(() => undefined)

/** Keeps the worker's copy of the settings the same as the page's (null: sync is off) */
export async function mirrorSyncConfig(config: unknown | null): Promise<void> {
  try {
    if (config) await setMeta(CONFIG_META_KEY, config)
    else await deleteMeta(CONFIG_META_KEY)
  } catch {
    // Private mode or a full disk: the page itself syncs as before, only the background runs miss out
  }
}

/** The last runs the service worker made on its own (newest first) */
export async function readBackgroundRuns(): Promise<BackgroundRun[]> {
  try {
    return (await getMeta<BackgroundRun[]>(RUNS_META_KEY)) ?? []
  } catch {
    return []
  }
}

/** Notes a run of the worker (the last few are kept) */
export async function addBackgroundRun(run: BackgroundRun): Promise<void> {
  try {
    await setMeta(RUNS_META_KEY, [run, ...(await readBackgroundRuns())].slice(0, 5))
  } catch {
    // Only the log is lost
  }
}
