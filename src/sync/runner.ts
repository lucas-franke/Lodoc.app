import { setLogEdits } from '@/db/activity'
import { onTableWrite } from '@/db/db'
import { flushPendingSaves } from '@/lib/pending-saves'
import { disablePeriodicBackgroundSync, enablePeriodicBackgroundSync, requestBackgroundSync } from './background-register'
import { mirrorSyncConfig } from './config-store'
import { CouchError, createCouch, type Couch, type CouchConfig } from './couch'
import { forgetSyncState, isApplyingRemote, dbHooks, dexieStore, setSyncTarget } from './db-store'
import { docId, syncOnce, type Kind, type SyncResult } from './engine'

// When sync runs: soon after something is edited, when the app opens or comes back to the front, when the device is
// online again, and whenever the server's changes feed (held open as a long poll, as LiveSync does) says another
// device wrote something. Without a server set up, none of this starts and Lodoc stays purely local.

const CONFIG_KEY = 'lodoc:sync'
const LAST_SYNC_KEY = 'lodoc:sync:last'

export interface SyncConfig extends CouchConfig {
  enabled: boolean
}

export type SyncPhase = 'off' | 'idle' | 'syncing' | 'offline' | 'error'

export interface SyncStatus {
  phase: SyncPhase
  /** When the last round finished without an error */
  lastSync?: number
  error?: string
  /** Problems with single documents in the last round (the rest went through) */
  failed?: SyncResult['failed']
  /** Documents from a newer Lodoc that this one leaves alone */
  skipped?: number
}

// ---- settings ----

export function getSyncConfig(): SyncConfig | null {
  try {
    const raw = localStorage.getItem(CONFIG_KEY)
    if (!raw) return null
    const value = JSON.parse(raw) as Partial<SyncConfig>
    return typeof value.url === 'string' && typeof value.db === 'string' ? ({ enabled: false, ...value } as SyncConfig) : null
  } catch {
    return null
  }
}

function saveSyncConfig(config: SyncConfig | null) {
  if (config) localStorage.setItem(CONFIG_KEY, JSON.stringify(config))
  else localStorage.removeItem(CONFIG_KEY)
  // The service worker reads its own copy (it has no localStorage)
  void mirrorSyncConfig(config)
}

const targetOf = (config: CouchConfig) => `${config.url.trim().replace(/\/+$/, '')}/${config.db.trim()}`

// ---- status (for useSyncExternalStore) ----

let status: SyncStatus = { phase: 'off', lastSync: Number(localStorage.getItem(LAST_SYNC_KEY)) || undefined }
const statusListeners = new Set<() => void>()
function setStatus(next: Partial<SyncStatus>) {
  status = { ...status, ...next }
  for (const listener of statusListeners) listener()
}
export const syncStatus = {
  get: () => status,
  subscribe(listener: () => void) {
    statusListeners.add(listener)
    return () => void statusListeners.delete(listener)
  },
}

// ---- what changed here since the last round ----

const KIND_OF_TABLE: Record<string, Kind> = { notes: 'note', folders: 'folder', boards: 'board', assets: 'asset', activity: 'activity' }
/** Records written here since the last round; 'all' compares every record (after start, or a whole table changed) */
let dirty: Set<string> | 'all' = 'all'

function markDirty(keys: string[] | 'all') {
  if (dirty === 'all') return
  if (keys === 'all') dirty = 'all'
  else for (const key of keys) dirty.add(key)
}

function takeDirty(): Set<string> | 'all' {
  const taken = dirty
  dirty = new Set()
  return taken
}

onTableWrite(({ table, keys }) => {
  const kind = KIND_OF_TABLE[table]
  if (!kind || isApplyingRemote()) return
  markDirty(keys ? keys.map((id) => docId(kind, id)) : 'all')
  if (config?.enabled) scheduleSync()
})

// ---- running ----

let config: SyncConfig | null = null
let couch: Couch | null = null
let running: Promise<void> | null = null
let again = false
let timer: number | undefined
let firstScheduled = 0

/** A round a moment after the last edit (typing doesn't start one per key), but at the latest after 10 seconds */
function scheduleSync(delay = 1500) {
  const now = Date.now()
  if (!timer) firstScheduled = now
  window.clearTimeout(timer)
  const wait = Math.max(0, Math.min(delay, firstScheduled + 10_000 - now))
  timer = window.setTimeout(() => {
    timer = undefined
    void syncNow().catch(() => undefined)
  }, wait)
}

/** One tab at a time talks to the server (they share the database and the sync state) */
function withLock<T>(fn: () => Promise<T>): Promise<T> {
  return navigator.locks ? navigator.locks.request('lodoc-sync', fn) : fn()
}

/** Runs a round now (or right after the one running). Rejects with the error the round ended with. */
export function syncNow(): Promise<void> {
  if (!config?.enabled || !couch) return Promise.resolve()
  if (running) {
    again = true
    return running
  }
  running = (async () => {
    try {
      do {
        again = false
        await withLock(round)
      } while (again)
    } finally {
      running = null
    }
  })()
  return running
}

async function round() {
  if (!couch) return
  setStatus({ phase: 'syncing' })
  await flushPendingSaves()
  const keys = takeDirty()
  try {
    const result = await syncOnce(dexieStore, couch, dbHooks, { dirty: keys })
    const now = Date.now()
    localStorage.setItem(LAST_SYNC_KEY, String(now))
    setStatus({ phase: 'idle', lastSync: now, error: undefined, failed: result.failed, skipped: result.skipped })
    // Refused documents are tried again next time
    if (result.failed.length) markDirty(result.failed.map((f) => f.id))
  } catch (error) {
    markDirty(keys === 'all' ? 'all' : [...keys])
    reportError(error)
    throw error
  }
}

function reportError(error: unknown) {
  if (error instanceof CouchError && error.status === 0) {
    setStatus({ phase: 'offline', error: error.message })
    // The server can't be reached (away from home): have the browser wake the worker when there is a network again
    void requestBackgroundSync()
  }
  else setStatus({ phase: 'error', error: error instanceof Error ? error.message : String(error) })
}

// ---- the server's changes feed, held open while the app is in front ----

let watching: AbortController | null = null

function stopWatching() {
  watching?.abort()
  watching = null
}

async function watch() {
  stopWatching()
  const controller = new AbortController()
  watching = controller
  let backoff = 5000
  while (!controller.signal.aborted && couch && document.visibilityState === 'visible') {
    try {
      const since = await dexieStore.getSeq()
      const changes = await couch.changes({ since, longpoll: true, timeout: 50_000, limit: 1, signal: controller.signal })
      backoff = 5000
      if (changes.results.length) await syncNow()
    } catch (error) {
      if (controller.signal.aborted) return
      // A wrong password won't get better by asking again: wait for new settings
      if (error instanceof CouchError && (error.status === 401 || error.status === 403)) {
        reportError(error)
        return
      }
      await new Promise((resolve) => window.setTimeout(resolve, backoff))
      backoff = Math.min(backoff * 2, 5 * 60_000)
    }
  }
}

function onVisible() {
  if (!config?.enabled) return
  if (document.visibilityState === 'visible') {
    void syncNow().catch(() => undefined)
    void watch()
  } else {
    // A round still runs so what was just typed reaches the server; the open request isn't kept in the background
    stopWatching()
    void syncNow().catch(() => undefined)
  }
}

function onOnline() {
  if (!config?.enabled) return
  void syncNow().catch(() => undefined)
  void watch()
}

let listening = false
function listen() {
  if (listening) return
  listening = true
  document.addEventListener('visibilitychange', onVisible)
  window.addEventListener('online', onOnline)
}

function begin(next: SyncConfig) {
  config = next
  couch = createCouch(next)
  setLogEdits(true)
  dirty = 'all'
  listen()
  // Settings saved before the worker's copy existed get it now
  void mirrorSyncConfig(next)
  void enablePeriodicBackgroundSync()
  setStatus({ phase: 'idle', error: undefined, failed: undefined })
  void syncNow().catch(() => undefined)
  if (document.visibilityState === 'visible') void watch()
}

/** On start: sync goes on where it was, if a server is set up */
export async function startSync() {
  const saved = getSyncConfig()
  if (!saved?.enabled) return
  await setSyncTarget(targetOf(saved))
  begin(saved)
}

/**
 * Checks the server (creating the database if the account may), then syncs with it from now on. What is on this
 * device and what is on the server are merged: nothing is deleted on either side by connecting.
 */
export async function connectSync(next: CouchConfig): Promise<void> {
  const candidate = createCouch(next)
  await candidate.ensure()
  await candidate.info()
  stopWatching()
  const saved: SyncConfig = { ...next, url: next.url.trim().replace(/\/+$/, ''), db: next.db.trim(), enabled: true }
  saveSyncConfig(saved)
  await setSyncTarget(targetOf(saved))
  begin(saved)
  await syncNow()
}

/** Stops syncing. The notes stay on this device and on the server; connecting again merges them afresh. */
export async function disconnectSync() {
  stopWatching()
  window.clearTimeout(timer)
  timer = undefined
  await running?.catch(() => undefined)
  const saved = getSyncConfig()
  // The address and name stay filled in for next time; the password doesn't
  if (saved) saveSyncConfig({ ...saved, password: undefined, enabled: false })
  config = null
  couch = null
  void disablePeriodicBackgroundSync()
  setLogEdits(false)
  await forgetSyncState()
  localStorage.removeItem(LAST_SYNC_KEY)
  setStatus({ phase: 'off', lastSync: undefined, error: undefined, failed: undefined, skipped: undefined })
}
