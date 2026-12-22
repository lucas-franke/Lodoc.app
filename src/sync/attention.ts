import type { SyncStatus } from './runner'

// When sync needs a person: the one rule behind the sidebar's Sync row and the overview in Settings. Everything that
// sorts itself out (being offline or away from home, one failed round) stays quiet.

const DAY = 24 * 60 * 60 * 1000
/** Not a single round for this long, while they fail: the server is off, has moved, or its certificate ran out */
export const STALE_DAYS = 7

export interface SyncAttention {
  kind: 'login' | 'unsent' | 'stale'
  /** Beside the word "Sync" in the sidebar */
  short: string
  /** The whole sentence, for screen readers and Settings */
  text: string
}

/**
 * What is wrong, or null. It follows how the last round ended and not what sync is doing right now, so nothing
 * flickers while a round runs (`loginFailed`, `failed` and `error` stay until the next one has finished).
 */
export function syncAttention(status: SyncStatus, now: number): SyncAttention | null {
  if (status.phase === 'off') return null
  if (status.loginFailed) return { kind: 'login', short: 'Login failed', text: 'Your server did not accept the login' }
  const failed = status.failed?.length ?? 0
  if (failed) return { kind: 'unsent', short: `${failed} not sent`, text: `${failed === 1 ? '1 item' : `${failed} items`} could not be sent to your server` }
  if (!status.error) return null
  if (!status.lastSync) return { kind: 'stale', short: 'Not synced yet', text: 'Nothing has been synced with your server yet' }
  const days = Math.floor((now - status.lastSync) / DAY)
  return days >= STALE_DAYS ? { kind: 'stale', short: `${days} days ago`, text: `Not synced with your server for ${days} days` } : null
}
