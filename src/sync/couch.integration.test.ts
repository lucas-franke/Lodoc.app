import { describe, expect, it } from 'vitest'
import { createCouch } from './couch'
import { syncOnce, type LocalRecord, type SyncHooks } from './engine'
import { memoryStore } from './memory-store'

// Against a real CouchDB (or a compatible server). Skipped unless one is given:
//   COUCHDB_URL=http://admin:secret@localhost:5984 npm test -- src/sync/couch.integration
// A fresh database is made for each run and removed afterwards.

// (the app's tsconfig has no Node types: process is reached through globalThis)
const url = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.COUCHDB_URL

describe.skipIf(!url)('sync against a real CouchDB', () => {
  const parsed = new URL(url ?? 'http://localhost')
  const server = `${parsed.protocol}//${parsed.host}`
  const auth = { username: decodeURIComponent(parsed.username) || undefined, password: decodeURIComponent(parsed.password) || undefined }
  const hooks: SyncHooks = { validate: (_kind, data) => data as LocalRecord }
  const note = (id: string, title: string, updatedAt: number): LocalRecord => ({ id, title, content: [{ type: 'paragraph' }], folderId: null, order: 0, favorite: false, pinned: false, tags: [], createdAt: 1, updatedAt })

  it('syncs two devices, with an image and a conflict', async () => {
    const db = `lodoc-test-${Date.now()}`
    const couch = createCouch({ url: server, db, ...auth })
    await couch.ensure()
    try {
      const a = memoryStore()
      const b = memoryStore()
      const sync = (device: typeof a) => syncOnce(device.store, couch, hooks, { dirty: 'all' })

      const blob = new Blob([new Uint8Array(4096).map((_, i) => i % 256)], { type: 'image/png' })
      a.table('asset').set('img', { id: 'img', blob, mimeType: 'image/png', name: 'p.png', width: 2, height: 2, createdAt: 1 })
      for (let i = 0; i < 120; i++) a.table('note').set(`n${i}`, note(`n${i}`, `Note ${i}`, 10))
      expect((await sync(a)).pushed).toBe(121)
      expect((await sync(b)).pulled).toBe(121)
      const image = b.table('asset').get('img') as LocalRecord & { blob: Blob }
      expect(new Uint8Array(await image.blob.arrayBuffer())).toEqual(new Uint8Array(await blob.arrayBuffer()))

      a.table('note').set('n1', note('n1', 'A', 30))
      b.table('note').set('n1', note('n1', 'B', 20))
      a.table('note').delete('n2')
      await sync(a)
      const result = await sync(b)
      expect(result.conflicts).toBe(1)
      expect(b.table('note').get('n1')?.title).toBe('A')
      expect(b.table('note').has('n2')).toBe(false)
      expect(await sync(a)).toMatchObject({ pulled: 0, pushed: 0 })
      expect(await sync(b)).toMatchObject({ pulled: 0, pushed: 0 })
    } finally {
      const headers: Record<string, string> = {}
      if (auth.username) headers.Authorization = `Basic ${btoa(`${auth.username}:${auth.password ?? ''}`)}`
      await fetch(`${server}/${db}`, { method: 'DELETE', headers })
    }
  }, 60_000)
})
