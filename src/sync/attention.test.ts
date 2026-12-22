import { describe, expect, it } from 'vitest'
import { syncAttention } from './attention'

const DAY = 24 * 60 * 60 * 1000
const now = 100 * DAY
const kind = (status: Parameters<typeof syncAttention>[0]) => syncAttention(status, now)?.kind ?? null

describe('when sync needs a person', () => {
  it('stays quiet while all is well, and when sync is off', () => {
    expect(kind({ phase: 'idle', lastSync: now })).toBe(null)
    expect(kind({ phase: 'off', loginFailed: true })).toBe(null)
    // Lodoc wasn't opened for long: nothing has failed yet
    expect(kind({ phase: 'syncing', lastSync: now - 30 * DAY })).toBe(null)
  })

  it('speaks up at once about a refused login', () => {
    expect(kind({ phase: 'error', lastSync: now, loginFailed: true, error: 'x' })).toBe('login')
    // Not gone while the next round tries again
    expect(kind({ phase: 'syncing', lastSync: now, loginFailed: true, error: 'x' })).toBe('login')
  })

  it('counts what could not be sent', () => {
    const failed = [{ id: 'note:1', reason: 'too large' }, { id: 'note:2', reason: 'too large' }]
    expect(syncAttention({ phase: 'idle', lastSync: now, failed }, now)).toMatchObject({ kind: 'unsent', short: '2 not sent' })
    expect(syncAttention({ phase: 'idle', lastSync: now, failed: failed.slice(1) }, now)?.text).toContain('1 item could')
    expect(kind({ phase: 'idle', lastSync: now, failed: [] })).toBe(null)
  })

  it('lets an unreachable server or another error be for a week', () => {
    for (const phase of ['offline', 'error', 'syncing'] as const) {
      expect(kind({ phase, error: 'x', lastSync: now - 7 * DAY + 1 })).toBe(null)
      expect(syncAttention({ phase, error: 'x', lastSync: now - 7 * DAY }, now)).toMatchObject({ kind: 'stale', short: '7 days ago' })
    }
  })

  it('says so when it never worked', () => {
    expect(kind({ phase: 'offline', error: 'x' })).toBe('stale')
  })
})
