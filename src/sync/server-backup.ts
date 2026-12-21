// Daily backups on the sync server. Sync mirrors: a note deleted by mistake is deleted on every device. So once a day,
// after a sync round, one device also puts the whole backup file (the same as Export backup) into the database as
// `backup:<day>`, and the newest few are kept. The sync engine leaves these documents alone (parseDocId knows no
// 'backup' kind), so they are neither pulled into nor pushed from any device; Settings lists them for a restore.

import { CouchError, type Couch, type CouchDoc } from './couch'

export const BACKUP_PREFIX = 'backup:'
/** The attachment holding the backup file */
export const BACKUP_FILE = 'lodoc.json'
/** How many daily backups stay on the server */
export const KEEP_SERVER_BACKUPS = 14

export interface ServerBackup {
  id: string
  /** The day it is for, YYYY-MM-DD */
  day: string
  createdAt: number
  /** The device that made it */
  device?: string
  /** Bytes of the backup file (0 while it is still being uploaded) */
  size: number
}

/** The day a backup is for, in local time: 2026-12-21 */
export function backupDay(time: number) {
  const d = new Date(time)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

const toBackup = (doc: CouchDoc): ServerBackup => ({
  id: doc._id,
  day: doc._id.slice(BACKUP_PREFIX.length),
  createdAt: typeof doc.createdAt === 'number' ? doc.createdAt : 0,
  device: typeof doc.device === 'string' ? doc.device : undefined,
  size: doc._attachments?.[BACKUP_FILE]?.length ?? 0,
})

/** The backups on the server, newest first (only finished ones: with their file) */
export async function listServerBackups(couch: Couch): Promise<ServerBackup[]> {
  const docs = await couch.allDocs(BACKUP_PREFIX, `${BACKUP_PREFIX}\ufff0`)
  return docs
    .filter((doc) => !doc._deleted && doc._attachments?.[BACKUP_FILE])
    .map(toBackup)
    .sort((a, b) => b.day.localeCompare(a.day))
}

/** The backup file of one server backup, ready for the usual import */
export function downloadServerBackup(couch: Couch, id: string): Promise<Blob> {
  return couch.attachment(id, BACKUP_FILE)
}

export interface BackupOptions {
  /** The backup file (project-file.ts buildProjectBlob) */
  build: () => Promise<Blob>
  device?: string
  now?: number
  /** Replace today's backup even if there is one (Back up now) */
  force?: boolean
}

/**
 * Makes today's backup on the server unless there is one already (another device may have made it). Returns the
 * backup that stands for today afterwards. The document is written first and its file after it, as an attachment:
 * that way the file's size doesn't count against CouchDB's limit for a document, and the bytes go as they are.
 */
export async function backUpToServer(couch: Couch, { build, device, now = Date.now(), force = false }: BackupOptions): Promise<ServerBackup> {
  const id = BACKUP_PREFIX + backupDay(now)
  let doc = await couch.get(id)
  if (doc?._attachments?.[BACKUP_FILE] && !force) return toBackup(doc)

  if (!doc) {
    const fresh: CouchDoc = { _id: id, createdAt: now, device }
    try {
      doc = { ...fresh, _rev: (await couch.put(fresh)).rev }
    } catch (error) {
      // Another device started today's backup a moment ago: that one stands
      if (error instanceof CouchError && error.status === 409) {
        const theirs = await couch.get(id)
        if (theirs) return toBackup(theirs)
      }
      throw error
    }
  } else if (force) {
    doc = { ...doc, createdAt: now, device }
    doc._rev = (await couch.put(doc)).rev
  }

  const file = await build()
  try {
    await couch.putAttachment(id, BACKUP_FILE, file, doc._rev)
  } catch (error) {
    // Another device saved its file for today in the meantime
    if (error instanceof CouchError && error.status === 409 && !force) {
      const theirs = await couch.get(id)
      if (theirs?._attachments?.[BACKUP_FILE]) return toBackup(theirs)
    }
    throw error
  }
  await pruneServerBackups(couch).catch(() => undefined)
  return { id, day: backupDay(now), createdAt: (doc.createdAt as number) ?? now, device, size: file.size }
}

/** Removes all but the newest backups */
export async function pruneServerBackups(couch: Couch, keep = KEEP_SERVER_BACKUPS) {
  const docs = (await couch.allDocs(BACKUP_PREFIX, `${BACKUP_PREFIX}\ufff0`)).sort((a, b) => b._id.localeCompare(a._id))
  const old = docs.slice(keep).filter((doc) => doc._rev)
  if (old.length) await couch.bulkDocs(old.map((doc) => ({ _id: doc._id, _rev: doc._rev, _deleted: true })))
}
