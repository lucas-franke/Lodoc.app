import { beforeEach, describe, expect, it, vi } from 'vitest'

const meta = vi.hoisted(() => ({ config: undefined as unknown, runs: [] as unknown[] }))
const engine = vi.hoisted(() => ({ syncOnce: vi.fn() }))

vi.mock('./config-store', () => ({
  CONFIG_META_KEY: 'config',
  getMeta: async () => meta.config,
  addBackgroundRun: async (run: unknown) => void meta.runs.unshift(run),
  targetOf: (c: { url: string; db: string }) => `${c.url}/${c.db}`,
}))
vi.mock('./db-store', () => ({ dexieStore: {}, dbHooks: {}, setSyncTarget: async () => undefined }))
vi.mock('./engine', () => engine)

const { backgroundRound } = await import('./background')
const { CouchError } = await import('./couch')

const CONFIG = { url: 'https://sync.example.com', db: 'lodoc', username: 'lodoc', password: 'secret', enabled: true }

describe('A sync round in the service worker', () => {
  beforeEach(() => {
    meta.config = CONFIG
    meta.runs = []
    engine.syncOnce.mockReset()
  })

  it('does nothing without a server set up, or with sync turned off', async () => {
    meta.config = undefined
    await backgroundRound('periodic')
    meta.config = { ...CONFIG, enabled: false }
    await backgroundRound('periodic')
    expect(engine.syncOnce).not.toHaveBeenCalled()
    expect(meta.runs).toEqual([])
  })

  it('compares everything and notes what came and went', async () => {
    engine.syncOnce.mockResolvedValue({ pulled: 2, pushed: 1, conflicts: 0, skipped: 0, failed: [] })
    await backgroundRound('periodic')
    expect(engine.syncOnce.mock.calls[0][3]).toEqual({ dirty: 'all' })
    expect(meta.runs[0]).toMatchObject({ kind: 'periodic', ok: true, pulled: 2, pushed: 1 })
  })

  it('rejects when the server could not be reached, so Chrome tries again', async () => {
    engine.syncOnce.mockRejectedValue(new CouchError(0, 'network', 'The server could not be reached'))
    await expect(backgroundRound('sync')).rejects.toThrow('could not be reached')
    expect(meta.runs[0]).toMatchObject({ kind: 'sync', ok: false })
  })

  it('notes other problems without asking to be run again', async () => {
    engine.syncOnce.mockRejectedValue(new CouchError(401, 'unauthorized', ''))
    await expect(backgroundRound('sync')).resolves.toBeUndefined()
    expect(meta.runs[0]).toMatchObject({ ok: false, error: 'The server did not accept the name or password' })
  })
})
