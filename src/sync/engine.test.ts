import { describe, expect, it } from 'vitest'
import { createCouch, type CouchDoc } from './couch'
import { docId, syncOnce, type LocalRecord, type SyncHooks } from './engine'
import { memoryStore } from './memory-store'
import { hashValue, stableStringify } from './stable'

// Two devices syncing through a CouchDB stand-in that keeps revisions, the changes feed and attachments the way the
// real one does (as far as sync uses them).

type Stored = { rev: string; doc: CouchDoc; deleted: boolean; seq: number; attachment?: { type: string; data: string } }

function fakeCouch() {
  const docs = new Map<string, Stored>()
  let seq = 0
  let exists = false
  const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

  function write(doc: CouchDoc): { id: string; ok?: true; rev?: string; error?: string } {
    const current = docs.get(doc._id)
    if (current && !current.deleted && doc._rev !== current.rev) return { id: doc._id, error: 'conflict' }
    if (current?.deleted && doc._rev && doc._rev !== current.rev) return { id: doc._id, error: 'conflict' }
    if (!current && doc._rev) return { id: doc._id, error: 'conflict' }
    const generation = current ? Number(current.rev.split('-')[0]) + 1 : 1
    const { _attachments, ...body } = doc
    const rev = `${generation}-${hashValue(body)}`
    const blob = _attachments?.blob
    const attachment = blob?.data ? { type: blob.content_type ?? '', data: blob.data } : current?.attachment
    docs.set(doc._id, { rev, deleted: !!doc._deleted, seq: ++seq, attachment, doc: { ...body, _id: doc._id, _rev: rev } })
    return { id: doc._id, ok: true, rev }
  }

  const fetchImpl = async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const url = new URL(String(input))
    const path = url.pathname.replace(/^\/notes/, '')
    const method = init.method ?? 'GET'
    if (path === '') {
      if (method === 'PUT') return exists ? reply(412, { error: 'file_exists' }) : ((exists = true), reply(201, { ok: true }))
      return exists ? reply(200, { db_name: 'notes', doc_count: docs.size, update_seq: String(seq) }) : reply(404, { error: 'not_found' })
    }
    if (path === '/_changes') {
      const since = Number(url.searchParams.get('since') ?? 0)
      const limit = Number(url.searchParams.get('limit') ?? Infinity)
      const rows = [...docs.entries()].filter(([, d]) => d.seq > since).sort((a, b) => a[1].seq - b[1].seq).slice(0, limit)
      const results = rows.map(([id, d]) => ({
        id,
        seq: String(d.seq),
        changes: [{ rev: d.rev }],
        ...(d.deleted ? { deleted: true } : {}),
        doc: d.deleted
          ? { _id: id, _rev: d.rev, _deleted: true }
          : { ...d.doc, ...(d.attachment ? { _attachments: { blob: { stub: true, content_type: d.attachment.type } } } : {}) },
      }))
      return reply(200, { results, last_seq: String(rows.length ? rows.at(-1)![1].seq : since) })
    }
    if (path === '/_bulk_docs') {
      const { docs: incoming } = JSON.parse(String(init.body)) as { docs: CouchDoc[] }
      return reply(201, incoming.map(write))
    }
    const [, id, attachment] = path.split('/').map(decodeURIComponent)
    const stored = docs.get(id)
    if (!stored || stored.deleted) return reply(404, { error: 'not_found' })
    if (attachment) {
      const bytes = Uint8Array.from(atob(stored.attachment!.data), (c) => c.charCodeAt(0))
      return new Response(new Blob([bytes], { type: stored.attachment!.type }))
    }
    return reply(200, stored.doc)
  }
  return { docs, fetchImpl, write, couch: createCouch({ url: 'https://couch.test/', db: 'notes' }, fetchImpl as typeof fetch) }
}

const note = (id: string, title: string, updatedAt: number): LocalRecord => ({
  id,
  title,
  content: [],
  folderId: null,
  order: 0,
  favorite: false,
  pinned: false,
  tags: [],
  createdAt: 1,
  updatedAt,
})

function device(couch: ReturnType<typeof fakeCouch>['couch']) {
  const { store, table } = memoryStore()
  const losers: LocalRecord[] = []
  const hooks: SyncHooks = {
    validate: (_kind, data) => (data && typeof data === 'object' && 'id' in data && !('broken' in data) ? (data as LocalRecord) : null),
    keepLoser: (_kind, loser) => void losers.push(loser),
  }
  return { store, table, losers, sync: () => syncOnce(store, couch, hooks, { dirty: 'all' }) }
}

describe('sync with CouchDB', () => {
  it('leaves the backups on the server alone (server-backup.ts)', async () => {
    const server = fakeCouch()
    const a = device(server.couch)
    server.write({ _id: 'backup:2026-12-21', createdAt: 1, device: 'Laptop' })
    a.table('note').set('n1', note('n1', 'Hello', 10))
    const result = await a.sync()
    expect(result).toMatchObject({ pulled: 0, pushed: 1 })
    expect(server.docs.get('backup:2026-12-21')?.rev.startsWith('1-')).toBe(true)
    expect(await a.store.getState('backup:2026-12-21')).toBeUndefined()
  })

  it('carries new notes, edits and deletions from one device to the other', async () => {
    const server = fakeCouch()
    const a = device(server.couch)
    const b = device(server.couch)
    a.table('note').set('n1', note('n1', 'Hello', 10))
    a.table('folder').set('f1', { id: 'f1', name: 'Work', parentId: null, order: 0, createdAt: 1 })

    expect((await a.sync()).pushed).toBe(2)
    expect((await b.sync()).pulled).toBe(2)
    expect(b.table('note').get('n1')?.title).toBe('Hello')

    b.table('note').set('n1', note('n1', 'Hello again', 20))
    await b.sync()
    await a.sync()
    expect(a.table('note').get('n1')?.title).toBe('Hello again')

    a.table('note').delete('n1')
    await a.sync()
    await b.sync()
    expect(b.table('note').has('n1')).toBe(false)
    expect(server.docs.get('note:n1')?.deleted).toBe(true)
  })

  it("carries Activity's lines, with the device they were made on", async () => {
    const server = fakeCouch()
    const a = device(server.couch)
    const b = device(server.couch)
    const line = { id: 'l1', at: 5, kind: 'change', text: 'Edited', item: { type: 'note', id: 'n1', title: 'Hello' }, device: { id: 'dev-a', name: 'Firefox on Windows', type: 'desktop' } }
    a.table('note').set('n1', note('n1', 'Hello', 10))
    a.table('activity').set('l1', line)
    await a.sync()
    expect(server.docs.get('activity:l1')?.doc).toMatchObject({ kind: 'activity', data: line })
    await b.sync()
    expect(b.table('activity').get('l1')).toEqual(line)
    // A line's time moves on while editing goes on
    b.table('activity').set('l1', { ...line, at: 9 })
    await b.sync()
    await a.sync()
    expect(a.table('activity').get('l1')?.at).toBe(9)
  })

  it('finds every change when it compares all records: new, edited, deleted, and nothing else', async () => {
    const server = fakeCouch()
    const a = device(server.couch)
    for (let i = 0; i < 9; i++) a.table('note').set(`n${i}`, note(`n${i}`, `Note ${i}`, 10))
    a.table('folder').set('f1', { id: 'f1', name: 'Work', parentId: null, order: 0, createdAt: 1 })
    await a.sync()
    const revs = new Map([...server.docs].map(([id, d]) => [id, d.rev]))

    a.table('note').set('n3', note('n3', 'Edited', 20))
    a.table('note').set('n10', note('n10', 'New', 20))
    a.table('note').delete('n8')
    a.table('folder').delete('f1')
    expect(await a.sync()).toMatchObject({ pushed: 4, pulled: 0, conflicts: 0, failed: [] })
    const sent = [...server.docs].filter(([id, d]) => revs.get(id) !== d.rev).map(([id, d]) => `${id}${d.deleted ? ' deleted' : ''}`)
    expect(sent.sort()).toEqual(['folder:f1 deleted', 'note:n10', 'note:n3', 'note:n8 deleted'])
    // A deletion that was synced isn't sent again
    expect((await a.sync()).pushed).toBe(0)
  })

  it('loses nothing written while all records are compared', async () => {
    const server = fakeCouch()
    const a = device(server.couch)
    for (let i = 0; i < 6; i++) a.table('note').set(`n${i}`, note(`n${i}`, `Note ${i}`, 10))
    await a.sync()

    a.table('note').set('n4', note('n4', 'First edit', 20))
    // After the first few were compared: one of them is edited, one deleted, a new one comes before them all, and the
    // one already found to differ is edited again. The app hears of these writes and sends them next (runner.ts).
    const written: string[] = []
    const write = (id: string, change: () => void) => {
      change()
      written.push(docId('note', id))
    }
    const pages = a.store.pages
    a.store.pages = async function* (kind) {
      let first = kind === 'note'
      for await (const page of pages(kind)) {
        yield page
        if (!first) continue
        first = false
        write('n0', () => a.table('note').set('n0', note('n0', 'Edited meanwhile', 30)))
        write('n1', () => a.table('note').delete('n1'))
        write('a', () => a.table('note').set('a', note('a', 'New meanwhile', 30)))
        write('n4', () => a.table('note').set('n4', note('n4', 'Second edit', 30)))
      }
    }
    await a.sync()
    a.store.pages = pages
    // What is sent is what is there at that moment, not what was compared
    expect(server.docs.get('note:n4')?.doc.data).toMatchObject({ title: 'Second edit' })

    await syncOnce(a.store, server.couch, { validate: () => null }, { dirty: written })
    expect(server.docs.get('note:n0')?.doc.data).toMatchObject({ title: 'Edited meanwhile' })
    expect(server.docs.get('note:a')?.doc.data).toMatchObject({ title: 'New meanwhile' })
    expect(server.docs.get('note:n1')?.deleted).toBe(true)
    // Everything is known now: comparing all again finds nothing
    expect((await a.sync()).pushed).toBe(0)
  })

  it('does nothing once both sides agree', async () => {
    const server = fakeCouch()
    const a = device(server.couch)
    a.table('note').set('n1', note('n1', 'Hello', 10))
    await a.sync()
    expect(await a.sync()).toMatchObject({ pulled: 0, pushed: 0, conflicts: 0 })
  })

  it('keeps the newer edit when both changed a note, and hands over the other one', async () => {
    const server = fakeCouch()
    const a = device(server.couch)
    const b = device(server.couch)
    a.table('note').set('n1', note('n1', 'Start', 10))
    await a.sync()
    await b.sync()

    a.table('note').set('n1', note('n1', 'From A', 30))
    b.table('note').set('n1', note('n1', 'From B', 20))
    await a.sync()
    const result = await b.sync()
    expect(result.conflicts).toBe(1)
    expect(b.table('note').get('n1')?.title).toBe('From A')
    expect(b.losers.map((l) => l.title)).toEqual(['From B'])

    // The newer one on the device that syncs second wins too, and is sent up
    b.table('note').set('n1', note('n1', 'B newer', 50))
    a.table('note').set('n1', note('n1', 'A older', 40))
    await a.sync()
    await b.sync()
    await a.sync()
    expect(a.table('note').get('n1')?.title).toBe('B newer')
    expect(b.table('note').get('n1')?.title).toBe('B newer')
    expect(b.losers.at(-1)?.title).toBe('A older')
  })

  it('lets an edit win over a deletion on the other device', async () => {
    const server = fakeCouch()
    const a = device(server.couch)
    const b = device(server.couch)
    a.table('note').set('n1', note('n1', 'Start', 10))
    await a.sync()
    await b.sync()

    a.table('note').delete('n1')
    b.table('note').set('n1', note('n1', 'Edited', 20))
    await a.sync()
    await b.sync()
    await a.sync()
    expect(a.table('note').get('n1')?.title).toBe('Edited')
    expect(b.table('note').get('n1')?.title).toBe('Edited')

    // and the other way round: deleted after the edit came in
    b.table('note').set('n1', note('n1', 'Edited twice', 30))
    a.table('note').delete('n1')
    await b.sync()
    await a.sync()
    expect(a.table('note').get('n1')?.title).toBe('Edited twice')
  })

  it('treats the same record on two devices (one backup imported twice) as no conflict', async () => {
    const server = fakeCouch()
    const a = device(server.couch)
    const b = device(server.couch)
    a.table('note').set('n1', note('n1', 'Same', 10))
    b.table('note').set('n1', note('n1', 'Same', 10))
    await a.sync()
    const result = await b.sync()
    expect(result).toMatchObject({ conflicts: 0, pushed: 0 })
  })

  it('sends images with their bytes', async () => {
    const server = fakeCouch()
    const a = device(server.couch)
    const b = device(server.couch)
    const blob = new Blob([new Uint8Array([1, 2, 3, 250])], { type: 'image/png' })
    a.table('asset').set('img', { id: 'img', blob, mimeType: 'image/png', name: 'x.png', width: 1, height: 1, createdAt: 1 })
    await a.sync()
    await b.sync()
    const copy = b.table('asset').get('img') as LocalRecord & { blob: Blob }
    expect(copy.name).toBe('x.png')
    expect([...new Uint8Array(await copy.blob.arrayBuffer())]).toEqual([1, 2, 3, 250])
    expect(await b.sync()).toMatchObject({ pulled: 0, pushed: 0 })
  })

  it('leaves documents it cannot read alone, without deleting or overwriting them', async () => {
    const server = fakeCouch()
    const b = device(server.couch)
    server.write({ _id: 'board:new', kind: 'board', data: { id: 'new', broken: true } })
    server.write({ _id: 'other:thing', data: {} })
    const result = await b.sync()
    expect(result).toMatchObject({ skipped: 1, pushed: 0 })
    expect(b.table('board').has('new')).toBe(false)
    expect(server.docs.get('board:new')?.deleted).toBe(false)
  })

  it('reads the feed in pages and resumes where it stopped', async () => {
    const server = fakeCouch()
    const a = device(server.couch)
    const b = device(server.couch)
    for (let i = 0; i < 250; i++) a.table('note').set(`n${i}`, note(`n${i}`, `Note ${i}`, i))
    await a.sync()
    expect((await b.sync()).pulled).toBe(250)
    a.table('note').set('n7', note('n7', 'Changed', 999))
    await a.sync()
    expect((await b.sync()).pulled).toBe(1)
  })

  it('looks only at the records it is told changed', async () => {
    const server = fakeCouch()
    const a = device(server.couch)
    a.table('note').set('n1', note('n1', 'One', 1))
    a.table('note').set('n2', note('n2', 'Two', 1))
    const hooks: SyncHooks = { validate: (_kind, data) => data as LocalRecord }
    const result = await syncOnce(a.store, server.couch, hooks, { dirty: [docId('note', 'n1')] })
    expect(result.pushed).toBe(1)
    expect(server.docs.has('note:n2')).toBe(false)
  })
})

describe('stableStringify', () => {
  it('ignores key order and undefined values', () => {
    expect(stableStringify({ b: 1, a: { d: [1, undefined], c: undefined } })).toBe(stableStringify({ a: { d: [1, null] }, b: 1 }))
  })
})
