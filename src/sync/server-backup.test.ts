import { describe, expect, it } from 'vitest'
import { createCouch, type CouchDoc } from './couch'
import { BACKUP_FILE, backupDay, backUpToServer, downloadServerBackup, listServerBackups, pruneServerBackups } from './server-backup'

// A CouchDB stand-in for single documents, their attachments, _all_docs and deletions through _bulk_docs
function fakeCouch() {
  const docs = new Map<string, { doc: CouchDoc; file?: Blob }>()
  let gen = 0
  const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
  const conflict = () => reply(409, { error: 'conflict', reason: 'Document update conflict.' })
  const withStub = (id: string) => {
    const { doc, file } = docs.get(id)!
    return file ? { ...doc, _attachments: { [BACKUP_FILE]: { stub: true, length: file.size, content_type: file.type } } } : doc
  }
  const fetchImpl = async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const url = new URL(String(input))
    const path = url.pathname.replace(/^\/notes/, '')
    const method = init.method ?? 'GET'
    if (path === '/_all_docs') {
      const start = JSON.parse(url.searchParams.get('startkey')!) as string
      const end = JSON.parse(url.searchParams.get('endkey')!) as string
      const ids = [...docs.keys()].filter((id) => id >= start && id <= end).sort()
      return reply(200, { rows: ids.map((id) => ({ id, doc: withStub(id) })) })
    }
    if (path === '/_bulk_docs') {
      const { docs: incoming } = JSON.parse(String(init.body)) as { docs: CouchDoc[] }
      return reply(201, incoming.map((d) => (d._deleted && docs.get(d._id)?.doc._rev === d._rev ? (docs.delete(d._id), { id: d._id, ok: true }) : { id: d._id, error: 'conflict' })))
    }
    const [, id, attachment] = path.split('/').map(decodeURIComponent)
    const stored = docs.get(id)
    if (attachment) {
      if (method === 'GET') return stored?.file ? new Response(stored.file) : reply(404, { error: 'not_found' })
      if (stored && url.searchParams.get('rev') !== stored.doc._rev) return conflict()
      const rev = `${++gen}-x`
      docs.set(id, { doc: { ...(stored?.doc ?? { _id: id }), _rev: rev }, file: init.body as Blob })
      return reply(201, { ok: true, id, rev })
    }
    if (method === 'GET') return stored ? reply(200, withStub(id)) : reply(404, { error: 'not_found' })
    const doc = JSON.parse(String(init.body)) as CouchDoc
    if (stored ? doc._rev !== stored.doc._rev : doc._rev) return conflict()
    const rev = `${++gen}-x`
    docs.set(id, { doc: { ...doc, _attachments: undefined, _rev: rev }, file: stored?.file })
    return reply(201, { ok: true, id, rev })
  }
  return { docs, couch: createCouch({ url: 'https://couch.test/', db: 'notes' }, fetchImpl as typeof fetch) }
}

const DAY = 24 * 60 * 60 * 1000
const NOW = new Date(2026, 11, 21, 9, 14).getTime()
const file = (text: string) => async () => new Blob([text], { type: 'application/json' })

describe('backups on the sync server', () => {
  it('makes one a day, and the second device of the day keeps the first one', async () => {
    const { couch } = fakeCouch()
    const first = await backUpToServer(couch, { build: file('{"a":1}'), device: 'Laptop', now: NOW })
    expect(first).toMatchObject({ id: 'backup:2026-12-21', day: '2026-12-21', device: 'Laptop', size: 7 })

    let built = false
    const second = await backUpToServer(couch, { build: async () => ((built = true), new Blob(['{}'])), device: 'Phone', now: NOW + 3600_000 })
    expect(built).toBe(false)
    expect(second).toMatchObject({ device: 'Laptop', createdAt: NOW })
    expect(await (await downloadServerBackup(couch, first.id)).text()).toBe('{"a":1}')
  })

  it('replaces the day’s backup when asked to (Back up now)', async () => {
    const { couch } = fakeCouch()
    await backUpToServer(couch, { build: file('old'), device: 'Laptop', now: NOW })
    const again = await backUpToServer(couch, { build: file('newer'), device: 'Phone', now: NOW + 60_000, force: true })
    expect(again).toMatchObject({ device: 'Phone', size: 5 })
    expect(await (await downloadServerBackup(couch, again.id)).text()).toBe('newer')
  })

  it('finishes a backup whose file never arrived', async () => {
    const { couch } = fakeCouch()
    await couch.put({ _id: 'backup:2026-12-21', createdAt: NOW, device: 'Laptop' })
    expect(await listServerBackups(couch)).toEqual([])
    await backUpToServer(couch, { build: file('{}'), device: 'Phone', now: NOW })
    expect(await listServerBackups(couch)).toHaveLength(1)
  })

  it('keeps the newest 14 and lists them newest first', async () => {
    const { couch } = fakeCouch()
    for (let i = 0; i < 16; i++) await backUpToServer(couch, { build: file('{}'), now: NOW - i * DAY })
    const list = await listServerBackups(couch)
    expect(list).toHaveLength(14)
    expect(list[0].day).toBe('2026-12-21')
    expect(list.at(-1)!.day).toBe(backupDay(NOW - 13 * DAY))
    await pruneServerBackups(couch, 2)
    expect((await listServerBackups(couch)).map((b) => b.day)).toEqual(['2026-12-21', '2026-12-20'])
  })
})
