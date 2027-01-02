import Dexie, { type EntityTable } from 'dexie'
import type { DBCoreMutateRequest } from 'dexie'
import type { ActivityEntry, Asset, Board, DeviceRecord, Folder, Note, NoteVersion, ThemeRecord, TrashEntry, VersionImage } from './schema'
import type { DocState } from '@/sync/engine'

// The database keeps its original name (from before the app was called Lodoc), or existing notes would vanish.
// Nothing outside the app may open it under another name or decide its name: the components page (src/gallery) has
// no database at all.
export const db = new Dexie('localnotes') as Dexie & {
  notes: EntityTable<Note, 'id'>
  folders: EntityTable<Folder, 'id'>
  boards: EntityTable<Board, 'id'>
  assets: EntityTable<Asset, 'id'>
  trash: EntityTable<TrashEntry, 'id'>
  activity: EntityTable<ActivityEntry, 'id'>
  versions: EntityTable<NoteVersion, 'id'>
  versionImages: EntityTable<VersionImage, 'hash'>
  themes: EntityTable<ThemeRecord, 'id'>
  devices: EntityTable<DeviceRecord, 'id'>
  syncDocs: EntityTable<DocState, 'key'>
  syncMeta: EntityTable<{ key: string; value: string }, 'key'>
}

db.version(1).stores({
  notes: 'id, folderId, favorite, pinned, updatedAt',
  folders: 'id, parentId',
})

// v2: manual note order. Existing notes keep their previous order (most recently edited first).
db.version(2)
  .stores({
    notes: 'id, folderId, favorite, pinned, updatedAt',
    folders: 'id, parentId',
  })
  .upgrade((tx) =>
    tx
      .table('notes')
      .toCollection()
      .modify((note: Note) => {
        if (typeof note.order !== 'number') note.order = -note.updatedAt
      }),
  )

// v3: boards (infinite canvas) and the image bytes they use. Purely additive, notes and folders stay as they are.
db.version(3).stores({
  boards: 'id, createdAt',
  assets: 'id',
})

// v4: a trash for deleted notes, folders and boards (restorable for a while). Purely additive.
db.version(4).stores({
  trash: 'id, deletedAt',
})

// v5: Activity, a log of changes, deletions and messages (db/activity.ts). Purely additive.
db.version(5).stores({
  activity: 'id, at, item.id',
})

// v6: note history (db/versions.ts): earlier states of notes, and the images they use, stored once. Purely additive.
db.version(6).stores({
  versions: 'id, noteId, at',
  versionImages: 'hash',
})

// v7: self-hosted sync (sync/): per record the server's revision and a fingerprint of what was last synced, and
// where the server's changes feed was read up to. Purely additive.
db.version(7).stores({
  syncDocs: 'key',
  syncMeta: 'key',
})

// v8: with sync on, the own themes as sync carries them, and which theme each device uses (sync/themes.ts). What is
// drawn stays in localStorage. Purely additive.
db.version(8).stores({
  themes: 'id',
  devices: 'id',
})

// Writes to the tables that sync carries are announced (with the keys written, or null when a whole range went, e.g.
// a backup replacing everything), so sync knows what to look at and can start soon after. Every write path goes
// through here, also ones that don't change updatedAt.
export type TableWrite = { table: string; keys: string[] | null }
const writeListeners = new Set<(write: TableWrite) => void>()
export function onTableWrite(listener: (write: TableWrite) => void) {
  writeListeners.add(listener)
  return () => void writeListeners.delete(listener)
}
function writtenKeys(req: DBCoreMutateRequest): string[] | null {
  if (req.type === 'deleteRange') return null
  if (req.type === 'delete') return req.keys.map(String)
  if (req.keys) return req.keys.map(String)
  return req.values.map((v) => String((v as { id?: unknown }).id))
}
db.use({
  stack: 'dbcore',
  name: 'table-writes',
  create: (down) => ({
    ...down,
    table(name) {
      const table = down.table(name)
      return {
        ...table,
        async mutate(req) {
          const result = await table.mutate(req)
          if (writeListeners.size) {
            const write = { table: name, keys: writtenKeys(req) }
            for (const listener of writeListeners) listener(write)
          }
          return result
        },
      }
    },
  }),
})

// A newer version of the database can only open once every tab with an older one has closed it. A tab with the old app
// that is still open (on a phone often one long in the background, frozen, so it can't respond) holds it back, and
// until then nothing can be read: the app says so instead of showing an empty page (App.tsx), and goes on by itself
// once that tab lets go.
let blocked = false
const blockedListeners = new Set<() => void>()
function setBlocked(value: boolean) {
  blocked = value
  for (const listener of blockedListeners) listener()
}
db.on('blocked', () => setBlocked(true))
db.on('ready', () => setBlocked(false))
/** Whether opening the database waits for another tab (for useSyncExternalStore) */
export const databaseBlocked = {
  get: () => blocked,
  subscribe(listener: () => void) {
    blockedListeners.add(listener)
    return () => void blockedListeners.delete(listener)
  },
}

// The other way round: this tab is the old one. It closes the database so the newer tab can open it, and reloads into
// the new version: at once, or when it is next shown if it is in the background.
db.on('versionchange', () => {
  db.close()
  // The service worker (sync in the background) has no page to reload: it opens the newer database next time
  if (typeof document === 'undefined') return false
  const reload = () => location.reload()
  if (document.visibilityState === 'hidden') document.addEventListener('visibilitychange', reload, { once: true })
  else reload()
  return false
})
