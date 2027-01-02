import { z } from 'zod'
import { logChange } from '@/db/activity'
import { db } from '@/db/db'
import { forgetOverviewNote, noteTitle } from '@/db/notes'
import type { Note } from '@/db/schema'
import { announceNoteReplaced, keepVersion } from '@/db/versions'
import { boardSchema, folderSchema, noteSchema } from '@/lib/project-file'
import { packSeq, unpackSeq, type Kind, type LocalRecord, type LocalStore, type SyncHooks } from './engine'

// The app's side of sync: the engine's LocalStore over the Dexie database, and what happens around a change from
// the server (checking it, keeping the loser of a conflict in the note's history, telling an open editor).

const tableOf = (kind: Kind) =>
  ({ note: db.notes, folder: db.folders, board: db.boards, asset: db.assets, activity: db.activity, theme: db.themes, device: db.devices })[kind] as unknown as import('dexie').Table<LocalRecord, string>

/** Activity's messages (what a toast said) belong to the device that showed them; changes and deletions are synced */
const synced = (kind: Kind, record: LocalRecord | undefined) => (kind === 'activity' && record?.kind === 'message' ? undefined : record)

/** Records read at a time when all are compared: notes can hold images, so few enough to take only a moment */
const PAGE = 20

const SEQ = 'seq'
const TARGET = 'target'

/** True while records from the server are being written, so those writes don't count as local edits */
let applyingRemote = false
export const isApplyingRemote = () => applyingRemote

export const dexieStore: LocalStore = {
  async atomic(fn) {
    return db.transaction('rw', [db.notes, db.folders, db.boards, db.assets, db.activity, db.themes, db.devices, db.syncDocs, db.syncMeta], async () => {
      applyingRemote = true
      try {
        return await fn()
      } finally {
        applyingRemote = false
      }
    })
  },
  get: async (kind, id) => synced(kind, await tableOf(kind).get(id)),
  async *pages(kind) {
    const table = tableOf(kind)
    let page = await table.orderBy(':id').limit(PAGE).toArray()
    while (page.length) {
      yield page.filter((record) => synced(kind, record))
      if (page.length < PAGE) return
      page = await table.where(':id').above(page[page.length - 1].id).limit(PAGE).toArray()
    }
  },
  put: async (kind, record) => void (await tableOf(kind).put(record)),
  remove: (kind, id) => tableOf(kind).delete(id),
  getState: (key) => db.syncDocs.get(key),
  setState: async (state) => void (await db.syncDocs.put(state)),
  allStates: () => db.syncDocs.toArray(),
  getSeq: async () => unpackSeq((await db.syncMeta.get(SEQ))?.value),
  setSeq: async (value) => void (await db.syncMeta.put({ key: SEQ, value: packSeq(value) })),
}

/**
 * The server and database the sync state belongs to. When it changes (another server, another database, or sync
 * turned off and on again), what was known about the old one is forgotten and everything is compared afresh.
 */
export async function setSyncTarget(target: string) {
  const known = (await db.syncMeta.get(TARGET))?.value
  if (known === target) return
  await db.transaction('rw', db.syncDocs, db.syncMeta, async () => {
    await db.syncDocs.clear()
    await db.syncMeta.clear()
    await db.syncMeta.put({ key: TARGET, value: target })
  })
}

export async function forgetSyncState() {
  await db.transaction('rw', db.syncDocs, db.syncMeta, async () => {
    await db.syncDocs.clear()
    await db.syncMeta.clear()
  })
}

const assetSchema = z.object({
  id: z.string().min(1),
  mimeType: z.string(),
  name: z.string(),
  width: z.number(),
  height: z.number(),
  createdAt: z.number(),
})

const activitySchema = z.object({
  id: z.string().min(1),
  at: z.number(),
  kind: z.enum(['change', 'deleted']),
  text: z.string().max(2000),
  item: z.object({ type: z.enum(['note', 'folder', 'board']), id: z.string(), title: z.string() }).optional(),
  level: z.enum(['success', 'error', 'info']).optional(),
  trashId: z.string().optional(),
  device: z
    .object({ id: z.string().min(1), name: z.string().max(100), type: z.enum(['desktop', 'phone', 'tablet', 'service']).catch('desktop') })
    .optional(),
})

/** What makes it a theme here; its values are checked where they are used (sync/themes.ts), so ones from a newer version survive */
const themeRecordSchema = z.object({ id: z.string().min(1), name: z.string().max(200), createdAt: z.number(), updatedAt: z.number() })

const deviceSchema = z.object({
  id: z.string().min(1),
  name: z.string().max(100),
  type: z.enum(['desktop', 'phone', 'tablet', 'service']).catch('desktop'),
  theme: z.string().nullable(),
  updatedAt: z.number(),
})

const schemas = { theme: themeRecordSchema, device: deviceSchema, note: noteSchema, folder: folderSchema, board: boardSchema, asset: assetSchema, activity: activitySchema }

export const dbHooks: SyncHooks = {
  validate(kind, data) {
    const parsed = schemas[kind].safeParse(data)
    if (!parsed.success) return null
    // Fields this version doesn't know (from a newer one) are kept, so they survive an edit made here
    const record = { ...(data as object), ...parsed.data } as LocalRecord
    if (kind === 'note' && typeof record.order !== 'number') record.order = -(record.updatedAt ?? 0)
    return record
  },

  async keepLoser(kind, loser, winner) {
    if (kind === 'note') {
      const note = loser as unknown as Note
      // The version that lost goes into the note's history, where it can be compared and put back
      await keepVersion(note.id, { force: true, before: Promise.resolve(note) })
      logChange('Edited on two devices at once: the other version is in its history', {
        type: 'note',
        id: note.id,
        title: noteTitle(winner as unknown as Note),
      })
    } else if (kind === 'board' || kind === 'folder') {
      const title = String(winner.title ?? winner.name ?? '')
      logChange('Changed on two devices at once: the newer change was kept', { type: kind, id: winner.id, title })
    }
  },

  applied(kind, id, record) {
    if (kind !== 'note') return
    const note = record as unknown as Note | undefined
    if (note) {
      // An open editor reads its note only when it opens: it's told
      announceNoteReplaced(id, note.title, note.content)
      if (note.overview) void dropEmptyOverviewCopies(id)
    } else {
      forgetOverviewNote()
    }
  },
}

/**
 * Each device makes its own overview scratchpad the first time it shows the overview. When another device's one
 * arrives, an empty one made here goes, so the overview keeps showing the one with something in it.
 */
async function dropEmptyOverviewCopies(arrivedId: string) {
  const others = await db.notes.filter((n) => !!n.overview && n.id !== arrivedId).toArray()
  const empty = others.filter((n) => !/"(text|url)":"[^"]/.test(JSON.stringify(n.content)))
  if (!empty.length) return
  await db.notes.bulkDelete(empty.map((n) => n.id))
  forgetOverviewNote()
}
