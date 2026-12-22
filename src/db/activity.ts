import Dexie from 'dexie'
import { nanoid } from 'nanoid'
import { useSyncExternalStore } from 'react'
import { db } from './db'
import { thisDevice } from './device'
import type { ActivityEntry } from './schema'

// Activity: what changed (created, renamed, moved, …), what was deleted, and every message the app showed.
// Only structural changes are logged, not typing; with sync on, a note or board edited here gets one "Edited" line
// per stretch of work, so the other devices can see what changed. Each line then says which device it was made on.
// Without sync it stays on this device; with sync, changes and deletions go to the server too (messages don't).
// Never in backups.

const KEEP_DAYS = 90
const KEEP_ENTRIES = 500
const DAY = 24 * 60 * 60 * 1000

/** A rename this soon after creating something is part of creating it (e.g. naming a new folder) */
export const SETTLING_TIME = 2 * 60 * 1000

export type ActivityItem = NonNullable<ActivityEntry['item']>

/**
 * Adds a line to Activity. Never awaited and never part of the caller's transaction (callers are often
 * inside one that doesn't include the log), so logging can't hold up or break the change itself. Returns the
 * line's id (e.g. to offer Undo on it, see lib/activity-undo.ts).
 */
export function logActivity(entry: Omit<ActivityEntry, 'id' | 'at'>): string {
  // Which device made it only matters when other devices can see the line, so without sync it isn't looked up
  const row: ActivityEntry = { id: nanoid(), at: Date.now(), ...(logEdits && { device: deviceStamp() }), ...entry }
  void Dexie.ignoreTransaction(() => db.activity.add(row)).catch(() => {
    // the log is a convenience; losing a line is fine
  })
  return row.id
}

/** Changes made to the notes: "Created", "Renamed", … */
export const logChange = (text: string, item?: ActivityItem) => logActivity({ kind: 'change', text, item })

export const EDITED = 'Edited'
/** Edits this close together are one stretch of work: one "Edited" line */
export const EDIT_STRETCH = 30 * 60 * 1000
/** How often that line's time moves on while editing goes on (each move is sent to the server) */
const EDIT_STEP = 60 * 1000

let logEdits = false
/** Edits are logged, and lines say which device made them, while sync is on; turned on and off by sync */
export function setLogEdits(on: boolean) {
  logEdits = on
}

/**
 * What an edit does to the log, given the item's latest line: nothing (it was made here just now, or the line is
 * fresh enough), move that "Edited" line's time on, or add a new line.
 */
function deviceStamp(): NonNullable<ActivityEntry['device']> {
  const { id, name, type } = thisDevice()
  return { id, name, type }
}

export function editAction(latest: Pick<ActivityEntry, 'at' | 'kind' | 'text' | 'device'> | undefined, deviceId: string, now: number): 'skip' | 'bump' | 'add' {
  if (!latest || latest.kind !== 'change' || latest.device?.id !== deviceId || now - latest.at > EDIT_STRETCH) return 'add'
  if (latest.text === 'Created') return 'skip'
  if (latest.text !== EDITED) return 'add'
  return now - latest.at >= EDIT_STEP ? 'bump' : 'skip'
}

let editing: Promise<void> = Promise.resolve()

/** A note's or board's content was edited here */
export function logEdit(type: 'note' | 'board', id: string) {
  if (!logEdits) return
  // One at a time, so quick saves in a row find the line the one before made
  editing = editing.then(() =>
    Dexie.ignoreTransaction(async () => {
      const item = type === 'note' ? await db.notes.get(id) : await db.boards.get(id)
      if (!item) return
      const title = item.title.trim() || (type === 'note' ? 'Untitled' : 'Untitled board')
      const lines = await db.activity.where('item.id').equals(id).toArray()
      const latest = lines.reduce<ActivityEntry | undefined>((a, b) => (!a || b.at > a.at ? b : a), undefined)
      const now = Date.now()
      const action = editAction(latest, thisDevice().id, now)
      if (action === 'bump') await db.activity.update(latest!.id, { at: now, item: { type, id, title } })
      else if (action === 'add') logChange(EDITED, { type, id, title })
    }).catch(() => {}),
  )
}

/** Moving into another folder (reordering within one isn't logged) */
export function logMove(item: ActivityItem, from: string | null | undefined, to: string | null) {
  if ((from ?? null) === to) return
  void Dexie.ignoreTransaction(async () => {
    const folder = to ? await db.folders.get(to) : undefined
    logChange(to ? `Moved to "${folder?.name ?? 'a folder'}"` : 'Moved to the top level', item)
  }).catch(() => {})
}

/** Renames are logged unless they belong to creating the item, like naming a new folder */
export function logRename(item: ActivityItem, before: string, createdAt: number) {
  if (before === item.title || Date.now() - createdAt < SETTLING_TIME) return
  logChange(`Renamed (was "${before}")`, item)
}

/** A new note that was discarded unused leaves no trace */
export function forgetItem(id: string) {
  void Dexie.ignoreTransaction(() => db.activity.where('item.id').equals(id).delete()).catch(() => {})
}

/** Drops lines older than KEEP_DAYS and beyond the newest KEEP_ENTRIES; called once on start. */
export async function purgeOldActivity(now = Date.now()) {
  await db.activity.where('at').below(now - KEEP_DAYS * DAY).delete()
  const extra = (await db.activity.count()) - KEEP_ENTRIES
  if (extra > 0) await db.activity.orderBy('at').limit(extra).delete()
}

// When Activity was last looked at: errors after that get a dot on the sidebar row
const SEEN_KEY = 'localnotes:activitySeen'
const listeners = new Set<() => void>()
let seen = (() => {
  try {
    return Number(localStorage.getItem(SEEN_KEY)) || 0
  } catch {
    return 0
  }
})()

export function markActivitySeen() {
  seen = Date.now()
  try {
    localStorage.setItem(SEEN_KEY, String(seen))
  } catch {
    // the dot just comes back next time
  }
  listeners.forEach((l) => l())
}

export function useActivitySeen() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => seen,
  )
}
