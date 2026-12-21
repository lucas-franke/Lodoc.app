// Asks the browser to wake Lodoc's service worker for a sync round when the app isn't open (Chrome on Android; other
// browsers lack these APIs and nothing happens there). The worker side is in vite.config.ts (sw.js).
//   - Background Sync ('lodoc-sync'): once the device has a network again after a round could not reach the server.
//   - Periodic Background Sync ('lodoc-pull'): now and then for an installed app, to fetch what other devices wrote.
// The browser decides when; both are best effort.

export const SYNC_TAG = 'lodoc-sync'
export const PERIODIC_TAG = 'lodoc-pull'
const PERIODIC_MIN_INTERVAL = 12 * 60 * 60 * 1000

interface SyncRegistration extends ServiceWorkerRegistration {
  sync?: { register(tag: string): Promise<void> }
  periodicSync?: { register(tag: string, options: { minInterval: number }): Promise<void>; unregister(tag: string): Promise<void> }
}

async function registration(): Promise<SyncRegistration | null> {
  if (!('serviceWorker' in navigator)) return null
  try {
    return (await navigator.serviceWorker.ready) as SyncRegistration
  } catch {
    return null
  }
}

/** A round could not reach the server: have the worker try again when there is a network */
export async function requestBackgroundSync() {
  try {
    await (await registration())?.sync?.register(SYNC_TAG)
  } catch {
    // Not supported, or not allowed here
  }
}

/** On connecting: a regular visit by the worker */
export async function enablePeriodicBackgroundSync() {
  try {
    await (await registration())?.periodicSync?.register(PERIODIC_TAG, { minInterval: PERIODIC_MIN_INTERVAL })
  } catch {
    // Not supported, not installed as an app, or not allowed
  }
}

export async function disablePeriodicBackgroundSync() {
  try {
    await (await registration())?.periodicSync?.unregister(PERIODIC_TAG)
  } catch {
    // Nothing was registered
  }
}
