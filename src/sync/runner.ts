import { setLogEdits } from '@/db/activity'
import { onTableWrite } from '@/db/db'
import { thisDevice } from '@/db/device'
import { flushPendingSaves } from '@/lib/pending-saves'
import { buildProjectBlob } from '@/lib/project-file'
import { disablePeriodicBackgroundSync, enablePeriodicBackgroundSync, requestBackgroundSync } from './background-register'
import { mirrorSyncConfig, targetOf } from './config-store'
import { anySignal, CouchError, createCouch, type Couch, type CouchConfig } from './couch'
import { forgetSyncState, isApplyingRemote, dbHooks, dexieStore, setSyncTarget } from './db-store'
import { docId, syncOnce, type Kind, type SyncResult } from './engine'
import { startThemeSync, stopThemeSync } from './themes'
import { backupDay, backUpToServer, downloadServerBackup, listServerBackups, type ServerBackup } from './server-backup'

// When sync runs: soon after something is edited, when the app opens or comes back to the front, when the device is
// online again, and whenever the server's changes feed (held open as a long poll, as LiveSync does) says another
// device wrote something. Without a server set up, none of this starts and Lodoc stays purely local.

const CONFIG_KEY = 'lodoc:sync'
const LAST_SYNC_KEY = 'lodoc:sync:last'
/** The backup that stands on the server for the last day one was made (ServerBackup) */
const SERVER_BACKUP_KEY = 'lodoc:server-backup'

export interface SyncConfig extends CouchConfig {
  enabled: boolean
  /** A backup on the server once a day (server-backup.ts); on unless turned off */
  serverBackup?: boolean
}

export type SyncPhase = 'off' | 'idle' | 'syncing' | 'offline' | 'error'

export interface SyncStatus {
  phase: SyncPhase
  /** When the last round finished without an error */
  lastSync?: number
  error?: string
  /** The server refused the name or password (kept while the next round runs) */
  loginFailed?: boolean
  /** Problems with single documents in the last round (the rest went through) */
  failed?: SyncResult['failed']
  /** Documents from a newer Lodoc that this one leaves alone */
  skipped?: number
  /** The daily backup on the server: the latest one known here, whether one is being made, and what went wrong */
  backup?: { last?: ServerBackup; busy?: boolean; error?: string }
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

// ---- status (for useSyncExternalStore) ----

function readLastServerBackup(): ServerBackup | undefined {
  try {
    const raw = localStorage.getItem(SERVER_BACKUP_KEY)
    return raw ? (JSON.parse(raw) as ServerBackup) : undefined
  } catch {
    return undefined
  }
}

let status: SyncStatus = {
  phase: 'off',
  lastSync: Number(localStorage.getItem(LAST_SYNC_KEY)) || undefined,
  backup: { last: readLastServerBackup() },
}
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

const KIND_OF_TABLE: Record<string, Kind> = { notes: 'note', folders: 'folder', boards: 'board', assets: 'asset', activity: 'activity', themes: 'theme', devices: 'device' }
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
    setStatus({ phase: 'idle', lastSync: now, error: undefined, loginFailed: false, failed: result.failed, skipped: result.skipped })
    // Refused documents are tried again next time
    if (result.failed.length) markDirty(result.failed.map((f) => f.id))
    // Up to date with the server: a good moment for the day's backup there (after the lock: it isn't sync state)
    queueMicrotask(() => void backUpOnServer().catch(() => undefined))
  } catch (error) {
    markDirty(keys === 'all' ? 'all' : [...keys])
    reportError(error)
    throw error
  }
}

/** A wrong name or password, or an account without access to the database */
const isLoginError = (error: unknown) => error instanceof CouchError && (error.status === 401 || error.status === 403)

function reportError(error: unknown) {
  if (error instanceof CouchError && error.status === 0) {
    setStatus({ phase: 'offline', error: error.message })
    // The server can't be reached (away from home): have the browser wake the worker when there is a network again
    void requestBackgroundSync()
  }
  else setStatus({ phase: 'error', error: error instanceof Error ? error.message : String(error), loginFailed: isLoginError(error) })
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
      if (isLoginError(error)) {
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
  startThemeSync()
  // Settings saved before the worker's copy existed get it now
  void mirrorSyncConfig(next)
  void enablePeriodicBackgroundSync()
  setStatus({ phase: 'idle', error: undefined, loginFailed: false, failed: undefined })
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

/** What connecting is doing: reaching the server, then checking the account (the first round runs afterwards) */
export type ConnectStep = 'reach' | 'login'

/**
 * Checks the server (creating the database if the account may), then syncs with it from now on. What is on this
 * device and what is on the server are merged: nothing is deleted on either side by connecting. Each request gives up
 * when the server doesn't answer (couch.ts), and `signal` cancels; both before anything is saved.
 */
export async function connectSync(next: CouchConfig, { signal, onStep }: { signal?: AbortSignal; onStep?: (step: ConnectStep) => void } = {}): Promise<void> {
  const candidate = createCouch(next, signal ? (input, init) => fetch(input, { ...init, signal: init?.signal ? anySignal([init.signal, signal]) : signal }) : undefined)
  onStep?.('reach')
  await candidate.ensure()
  signal?.throwIfAborted()
  onStep?.('login')
  await candidate.info()
  signal?.throwIfAborted()
  stopWatching()
  const previous = getSyncConfig()
  const saved: SyncConfig = {
    ...next,
    url: next.url.trim().replace(/\/+$/, ''),
    db: next.db.trim(),
    enabled: true,
    serverBackup: previous?.serverBackup ?? true,
  }
  saveSyncConfig(saved)
  await setSyncTarget(targetOf(saved))
  begin(saved)
  await syncNow()
}

// ---- the daily backup on the server ----

let backingUp: Promise<ServerBackup | undefined> | null = null
/** After a failed backup, the next try waits (rounds run often) */
let backupRetryAt = 0
const BACKUP_RETRY = 30 * 60_000

/**
 * Makes the day's backup on the server if it is due (once a day, by whichever device gets there first), or now with
 * `force` (Back up now). Resolves with the backup that stands, or undefined when there is nothing to do.
 */
export function backUpOnServer({ force = false } = {}): Promise<ServerBackup | undefined> {
  if (!config?.enabled || !couch) return Promise.resolve(undefined)
  if (!force) {
    if (config.serverBackup === false || Date.now() < backupRetryAt) return Promise.resolve(undefined)
    if (status.backup?.last?.day === backupDay(Date.now())) return Promise.resolve(undefined)
  }
  if (backingUp) return backingUp
  const server = couch
  setStatus({ backup: { ...status.backup, busy: true } })
  backingUp = (async () => {
    try {
      const run = () => backUpToServer(server, { build: buildProjectBlob, device: thisDevice().name, force })
      // One tab at a time (they share the day)
      const last = await (navigator.locks ? navigator.locks.request('lodoc-server-backup', run) : run())
      localStorage.setItem(SERVER_BACKUP_KEY, JSON.stringify(last))
      backupRetryAt = 0
      setStatus({ backup: { last } })
      return last
    } catch (error) {
      backupRetryAt = Date.now() + BACKUP_RETRY
      setStatus({ backup: { last: status.backup?.last, error: error instanceof Error ? error.message : String(error) } })
      throw error
    } finally {
      backingUp = null
    }
  })()
  return backingUp
}

/** Turns the daily backup on the server on or off */
export function setServerBackup(on: boolean) {
  const saved = getSyncConfig()
  if (!saved) return
  const next = { ...saved, serverBackup: on }
  saveSyncConfig(next)
  if (config) config = { ...config, serverBackup: on }
  setStatus({ backup: { last: status.backup?.last } })
  if (on) void backUpOnServer().catch(() => undefined)
}

/** The backups on the server, newest first (sync must be set up) */
export function listBackupsOnServer(): Promise<ServerBackup[]> {
  return couch ? listServerBackups(couch) : Promise.resolve([])
}

/** A backup from the server as a file, for the usual import */
export async function downloadBackupFromServer(backup: ServerBackup): Promise<File> {
  if (!couch) throw new Error('Sync is not set up')
  const blob = await downloadServerBackup(couch, backup.id)
  return new File([blob], `lodoc-${backup.day}.json`, { type: 'application/json' })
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
  stopThemeSync()
  void disablePeriodicBackgroundSync()
  setLogEdits(false)
  await forgetSyncState()
  localStorage.removeItem(LAST_SYNC_KEY)
  localStorage.removeItem(SERVER_BACKUP_KEY)
  setStatus({ phase: 'off', lastSync: undefined, error: undefined, loginFailed: false, failed: undefined, skipped: undefined, backup: {} })
}
