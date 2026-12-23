import Dexie, { type IntervalTree, type Table } from 'dexie'
import { useSyncExternalStore } from 'react'
import { createLiveList } from '@/lib/live-list'
import { db } from './db'
import type { Board, Folder, Note } from './schema'

// Every list of notes (the sidebar, the overview, folders, tags, search…) shows the same ones, and reading them all is
// slow once there are many or they hold images. So they are read once and shared, and a saved note is read again alone.
// The notes are shared too: use them to show, never change them. To edit one, read it from the database.
// Folders and boards as well: every row and card asks for all folders, for its menu.

/** Notes that lists show (the sidebar, folders, the overview, pickers): all but the overview's own note */
export const isListed = (note: Pick<Note, 'overview'>) => !note.overview

/** The keys in a set of ranges, or null when it holds more than single keys (e.g. a whole table that was cleared) */
function singleKeys(tree: IntervalTree): string[] | null {
  const keys: string[] = []
  const nodes: (IntervalTree | null | undefined)[] = [tree]
  while (nodes.length) {
    const node = nodes.pop()
    if (!node || !('from' in node) || node.from === undefined) continue
    if (typeof node.from !== 'string' || node.from !== node.to) return null
    keys.push(node.from)
    nodes.push(node.l, node.r)
  }
  return keys
}

const listOf = <T extends { id: string }>(name: 'notes' | 'folders' | 'boards') => {
  const table = db[name] as unknown as Table<T, string>
  return createLiveList<T>({
    // Not part of a transaction (or live query) this may be called from
    all: () => Dexie.ignoreTransaction(async () => table.toArray()),
    some: (ids) => Dexie.ignoreTransaction(async () => table.bulkGet(ids)),
    // Dexie's own notice, which live queries follow too: also of what other tabs and the background sync write
    watch: (changed) =>
      Dexie.on.storagemutated.subscribe((parts) => {
        // "all": the page was asleep (back/forward cache) and may have missed something
        if (parts.all) return changed(null)
        const tree = parts[`idb://${db.name}/${name}/`]
        const ids = tree ? singleKeys(tree) : []
        if (!ids || ids.length) changed(ids)
      }),
  })
}
const notes = listOf<Note>('notes')
const folders = listOf<Folder>('folders')
const boards = listOf<Board>('boards')

let listedFrom: Note[] | undefined
let listed: Note[] | undefined
/** Stays the same list when only the overview's own note changed */
function getListed() {
  const all = notes.get()
  if (all !== listedFrom) {
    listedFrom = all
    const next = all?.filter(isListed)
    if (!next || !listed || next.length !== listed.length || next.some((n, i) => n !== listed![i])) listed = next
  }
  return listed
}

/** All notes, kept current; undefined until they have been read */
export const useNotes = () => useSyncExternalStore(notes.subscribe, notes.get)

/** The notes that lists show (isListed), kept current; undefined until they have been read */
export const useListedNotes = () => useSyncExternalStore(notes.subscribe, getListed)

/** All folders / boards, kept current; undefined until they have been read */
export const useFolders = () => useSyncExternalStore(folders.subscribe, folders.get)
export const useBoards = () => useSyncExternalStore(boards.subscribe, boards.get)

/** All notes, for code outside of components */
export const allNotes = notes.ready
