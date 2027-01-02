import { createCouch, type CouchDoc } from './couch'
import { hashValue } from './stable'

// For tests: a CouchDB stand-in that keeps revisions, the changes feed and attachments the way the
// real one does (as far as sync uses them).

type Stored = { rev: string; doc: CouchDoc; deleted: boolean; seq: number; attachment?: { type: string; data: string } }

export function fakeCouch() {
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
