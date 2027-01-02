import type { BulkResult, Couch, CouchDoc } from './couch'
import { hashValue } from './stable'

// Sync with a CouchDB database, the way Obsidian's LiveSync does: each note, folder, board and image is one document
// on the server ("note:<id>", …; an image's bytes as its attachment), and CouchDB's revisions tell when two devices
// changed the same thing. The local database stays the truth the app works with; this only carries changes both ways.
//
// What was last synced is kept per record: the server's revision and a fingerprint (hash) of the record at the time.
// A record whose fingerprint differs from it was changed here; a document with a revision other than the known one
// was changed elsewhere. When both happened, the newer edit (updatedAt) wins, the equal case going to the server's
// copy, and the other one is handed to `keepLoser` (notes keep it in their history), so nothing is lost silently.
// An edit beats a deletion on the other device.
//
// The engine knows nothing of Dexie or the browser: it works on a LocalStore (db-store.ts in the app, a Map in tests).

export type Kind = 'folder' | 'note' | 'board' | 'asset' | 'activity' | 'theme' | 'device'
/**
 * Folders first, so notes arrive in folders that exist; images before the notes and boards showing them; Activity's
 * lines after what they name. Themes come before the devices that say which one they use
 */
export const KINDS: Kind[] = ['folder', 'asset', 'note', 'board', 'activity', 'theme', 'device']

export type LocalRecord = { id: string; updatedAt?: number } & Record<string, unknown>

/** What was last synced for one record. `hash` null: the record didn't exist (deleted, or never here). */
export interface DocState {
  key: string
  rev: string
  hash: string | null
}

export interface LocalStore {
  /** Runs `fn` as one transaction over the records and the sync state (no network inside) */
  atomic<T>(fn: () => Promise<T>): Promise<T>
  get(kind: Kind, id: string): Promise<LocalRecord | undefined>
  /** Every record, a few at a time: the app gets its turn in between (a click, say), however many there are */
  pages(kind: Kind): AsyncIterable<LocalRecord[]>
  put(kind: Kind, record: LocalRecord): Promise<void>
  remove(kind: Kind, id: string): Promise<void>
  getState(key: string): Promise<DocState | undefined>
  setState(state: DocState): Promise<void>
  allStates(): Promise<DocState[]>
  getSeq(): Promise<string | undefined>
  setSeq(seq: string): Promise<void>
}

export interface SyncHooks {
  /** Checks a record that came from the server; null if it isn't one this version understands (it is then left alone) */
  validate(kind: Kind, data: unknown): LocalRecord | null
  /** The side that lost a conflict, to keep somewhere (a note's history) */
  keepLoser?(kind: Kind, loser: LocalRecord, winner: LocalRecord): Promise<void> | void
  /** A record was written from the server (undefined: deleted), after its transaction */
  applied?(kind: Kind, id: string, record: LocalRecord | undefined): void
}

export interface SyncResult {
  /** Records changed here from the server */
  pulled: number
  /** Records sent to the server */
  pushed: number
  /** Edited on both sides; one version kept by hooks.keepLoser */
  conflicts: number
  /** Documents from the server this version couldn't read */
  skipped: number
  /** Documents the server refused (with its reason) */
  failed: { id: string; reason: string }[]
}

export const docId = (kind: Kind, id: string) => `${kind}:${id}`

export function parseDocId(docId: string): { kind: Kind; id: string } | null {
  const at = docId.indexOf(':')
  if (at < 0) return null
  const kind = docId.slice(0, at) as Kind
  return KINDS.includes(kind) ? { kind, id: docId.slice(at + 1) } : null
}

/**
 * How far the server's feed was read, as it is stored: with the kinds that were understood then. A version that knows
 * more of them must read the feed again from the start, or it would never see the documents the one before it passed
 * over. What is known already is recognised by its revision, so nothing is written again.
 */
const SEQ_SEPARATOR = '|'
export const packSeq = (seq: string) => KINDS.join(',') + SEQ_SEPARATOR + seq
export function unpackSeq(stored: string | undefined): string | undefined {
  const prefix = KINDS.join(',') + SEQ_SEPARATOR
  return stored?.startsWith(prefix) ? stored.slice(prefix.length) : undefined
}

/** The fingerprint of a record; an image counts by its details and the size and type of its bytes (they never change) */
export function hashRecord(kind: Kind, record: LocalRecord | undefined): string | null {
  if (!record) return null
  if (kind === 'asset') {
    const { blob, ...rest } = record as LocalRecord & { blob?: Blob }
    return hashValue({ ...rest, blob: blob ? [blob.size, blob.type] : null })
  }
  return hashValue(record)
}

/** The document format's version, so a later format can be told apart */
const FORMAT = 1
const ATTACHMENT = 'blob'

async function blobToBase64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer())
  let binary = ''
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(binary)
}

async function toDoc(kind: Kind, record: LocalRecord, rev: string | undefined): Promise<CouchDoc> {
  const doc: CouchDoc = { _id: docId(kind, record.id), kind, lodoc: FORMAT }
  if (rev) doc._rev = rev
  if (typeof record.updatedAt === 'number') doc.updatedAt = record.updatedAt
  if (kind === 'asset') {
    const { blob, ...rest } = record as LocalRecord & { blob: Blob }
    doc.data = rest
    doc._attachments = { [ATTACHMENT]: { content_type: blob.type || 'application/octet-stream', data: await blobToBase64(blob) } }
  } else {
    doc.data = record
  }
  return doc
}

const updatedAt = (record: LocalRecord) => (typeof record.updatedAt === 'number' ? record.updatedAt : 0)

/** About this much JSON per bulk request (notes can hold images as data URLs) */
const BATCH_BYTES = 2_000_000
const BATCH_DOCS = 100
const PAGE = 100

export interface SyncOptions {
  /** Records to look at for local changes ("note:abc", …), or 'all' to compare every record (after start) */
  dirty: Iterable<string> | 'all'
  signal?: AbortSignal
}

/** One round: what changed on the server comes in, then what changed here goes out; repeated after a conflict */
export async function syncOnce(store: LocalStore, couch: Couch, hooks: SyncHooks, options: SyncOptions): Promise<SyncResult> {
  const result: SyncResult = { pulled: 0, pushed: 0, conflicts: 0, skipped: 0, failed: [] }
  let dirty: Iterable<string> | 'all' = options.dirty
  for (let round = 0; round < 3; round++) {
    await pull(store, couch, hooks, result, options.signal)
    const conflicted = await push(store, couch, dirty, result)
    if (!conflicted.length) break
    // Changed on the server in the meantime: take that in (resolving it) and send again what is still ours
    dirty = conflicted
  }
  return result
}

async function pull(store: LocalStore, couch: Couch, hooks: SyncHooks, result: SyncResult, signal?: AbortSignal) {
  let since = await store.getSeq()
  for (;;) {
    signal?.throwIfAborted()
    const page = await couch.changes({ since, limit: PAGE, includeDocs: true, signal })
    // Image bytes are fetched first: the transaction below can't wait for the network
    const blobs = new Map<string, Blob>()
    for (const change of page.results) {
      const doc = change.doc
      const parsed = parseDocId(change.id)
      if (!doc || doc._deleted || parsed?.kind !== 'asset' || !doc._attachments?.[ATTACHMENT]) continue
      const known = await store.getState(change.id)
      if (known?.rev === doc._rev) continue
      blobs.set(change.id, await couch.attachment(change.id, ATTACHMENT, doc._rev))
    }

    const after: (() => void | Promise<void>)[] = []
    await store.atomic(async () => {
      for (const change of page.results) {
        const parsed = parseDocId(change.id)
        if (!parsed || !change.doc) continue
        await applyChange(store, hooks, parsed.kind, parsed.id, change.doc, blobs.get(change.id), result, after)
      }
      await store.setSeq(page.last_seq)
    })
    for (const run of after) await run()
    since = page.last_seq
    if (page.results.length < PAGE) break
  }
}

/** One document from the server, against what is here */
async function applyChange(
  store: LocalStore,
  hooks: SyncHooks,
  kind: Kind,
  id: string,
  doc: CouchDoc,
  blob: Blob | undefined,
  result: SyncResult,
  after: (() => void | Promise<void>)[],
) {
  const key = docId(kind, id)
  const rev = doc._rev!
  const known = await store.getState(key)
  // Our own write, coming back
  if (known?.rev === rev) return

  const local = await store.get(kind, id)
  const localHash = hashRecord(kind, local)
  const changedHere = localHash !== (known?.hash ?? null)

  if (doc._deleted) {
    if (local && changedHere) {
      // Deleted there, edited here: the edit stays and goes back up (on top of the deletion)
      await store.setState({ key, rev, hash: null })
      return
    }
    if (local) {
      await store.remove(kind, id)
      result.pulled++
      after.push(() => hooks.applied?.(kind, id, undefined))
    }
    await store.setState({ key, rev, hash: null })
    return
  }

  let remote = hooks.validate(kind, doc.data)
  if (remote && kind === 'asset') remote = blob ? { ...remote, blob } : null
  if (!remote || remote.id !== id) {
    // From a newer version of Lodoc (or damaged): left as it is on both sides. The revision is taken as known, so an
    // unchanged copy here isn't sent over it; an edit made here later is.
    result.skipped++
    await store.setState({ key, rev, hash: localHash })
    return
  }
  const remoteHash = hashRecord(kind, remote)

  if (local && changedHere && localHash !== remoteHash) {
    result.conflicts++
    if (updatedAt(local) > updatedAt(remote)) {
      // Ours is newer: it stays, and is sent on top of the server's revision; theirs is kept as the loser
      await store.setState({ key, rev, hash: remoteHash })
      const loser = remote
      after.push(() => hooks.keepLoser?.(kind, loser, local))
      return
    }
    const loser = local
    after.push(() => hooks.keepLoser?.(kind, loser, remote))
  }
  if (localHash !== remoteHash) {
    await store.put(kind, remote)
    result.pulled++
    const written = remote
    after.push(() => hooks.applied?.(kind, id, written))
  }
  await store.setState({ key, rev, hash: remoteHash })
}

interface Outgoing {
  key: string
  kind: Kind
  id: string
  /** What is sent: the fingerprint of the record, or null for a deletion */
  hash: string | null
  doc: CouchDoc
  size: number
}

/**
 * The records that differ from what was last synced, found by comparing all of them. Nothing is decided here: push
 * reads each one again before it sends it. A record written while this runs may be missed; the caller hears of that
 * write itself and has it in the next round (runner.ts).
 */
async function changedKeys(store: LocalStore): Promise<Set<string>> {
  const states = new Map((await store.allStates()).map((state) => [state.key, state]))
  const changed = new Set<string>()
  for (const kind of KINDS) {
    for await (const page of store.pages(kind)) {
      for (const record of page) {
        const key = docId(kind, record.id)
        if (hashRecord(kind, record) !== (states.get(key)?.hash ?? null)) changed.add(key)
        states.delete(key)
      }
    }
  }
  // Synced once, and not here any more: deleted
  for (const state of states.values()) if (state.hash !== null) changed.add(state.key)
  return changed
}

async function push(store: LocalStore, couch: Couch, dirty: Iterable<string> | 'all', result: SyncResult) {
  const outgoing: Outgoing[] = []
  for (const key of dirty === 'all' ? await changedKeys(store) : new Set(dirty)) {
    const parsed = parseDocId(key)
    if (!parsed) continue
    const [record, known] = await Promise.all([store.get(parsed.kind, parsed.id), store.getState(key)])
    const hash = hashRecord(parsed.kind, record)
    if (hash === (known?.hash ?? null)) continue
    let doc: CouchDoc
    if (record) doc = await toDoc(parsed.kind, record, known?.rev)
    else if (known?.rev) doc = { _id: key, _rev: known.rev, _deleted: true }
    else continue
    // Images count by their bytes (base64), everything else by its JSON
    const size = JSON.stringify(doc).length
    outgoing.push({ key, ...parsed, hash, doc, size })
  }

  const conflicted: string[] = []
  for (const batch of batches(outgoing)) {
    const answers = await couch.bulkDocs(batch.map((o) => o.doc))
    const byId = new Map<string, BulkResult>(answers.map((a) => [a.id, a]))
    await store.atomic(async () => {
      for (const item of batch) {
        const answer = byId.get(item.key)
        if (answer?.ok && answer.rev) {
          // The fingerprint of what was sent: if the record changed meanwhile, it still differs and goes next time
          await store.setState({ key: item.key, rev: answer.rev, hash: item.hash })
          result.pushed++
        } else if (answer?.error === 'conflict') {
          conflicted.push(item.key)
        } else {
          result.failed.push({ id: item.key, reason: answer?.reason || answer?.error || 'No answer from the server' })
        }
      }
    })
  }
  return conflicted
}

function* batches(items: Outgoing[]) {
  let batch: Outgoing[] = []
  let bytes = 0
  for (const item of items) {
    if (batch.length && (bytes + item.size > BATCH_BYTES || batch.length >= BATCH_DOCS)) {
      yield batch
      batch = []
      bytes = 0
    }
    batch.push(item)
    bytes += item.size
  }
  if (batch.length) yield batch
}
