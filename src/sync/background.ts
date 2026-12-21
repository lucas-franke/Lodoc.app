// A sync round run by the service worker while Lodoc is closed (Chrome on Android wakes it: background-register.ts).
// The same round as in the app (engine.ts over db-store.ts), with the settings the page mirrored (config-store.ts).
// sw.js only calls this when no window of Lodoc is open: an open app syncs by itself, and an open editor would not
// learn about notes changed from here.

import { addBackgroundRun, CONFIG_META_KEY, getMeta, targetOf, type BackgroundRun } from './config-store'
import { CouchError, createCouch, type CouchConfig } from './couch'
import { dbHooks, dexieStore, setSyncTarget } from './db-store'
import { syncOnce } from './engine'

/** The lock the app takes too (runner.ts withLock): one sync at a time across tabs and the worker */
const LOCK = 'lodoc-sync'

/**
 * Syncs once. Rejects when the server could not be reached, so that Background Sync tries again later; other
 * outcomes are noted in the log that Settings › Backup & sync shows.
 */
export async function backgroundRound(kind: BackgroundRun['kind']): Promise<void> {
  const config = await getMeta<CouchConfig & { enabled?: boolean }>(CONFIG_META_KEY).catch(() => undefined)
  if (!config?.enabled || !config.password) return
  const run: BackgroundRun = { kind, at: Date.now(), ok: false }
  try {
    const couch = createCouch(config)
    await setSyncTarget(targetOf(config))
    const round = () => syncOnce(dexieStore, couch, dbHooks, { dirty: 'all' })
    const result = await (navigator.locks ? navigator.locks.request(LOCK, round) : round())
    Object.assign(run, { ok: true, pulled: result.pulled, pushed: result.pushed })
  } catch (error) {
    run.error = error instanceof Error ? error.message : String(error)
    await addBackgroundRun(run)
    if (error instanceof CouchError && error.status === 0) throw error
    return
  }
  await addBackgroundRun(run)
}
