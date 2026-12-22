import { useSyncExternalStore } from 'react'

// Undo on a line in Activity: what a message offers for a few seconds stays available there after it has closed.
// Kept in memory like the message's own Undo, so it lasts until it is used or Lodoc is reloaded. Deletions don't need
// it: they are in the Trash, and their lines have Restore.

type Undo = () => void | Promise<void>

/** Activity line id → what takes it back */
let undos: ReadonlyMap<string, Undo> = new Map()
const listeners = new Set<() => void>()

function set(next: Map<string, Undo>) {
  undos = next
  listeners.forEach((l) => l())
}

/** The line `id` can be taken back with `run` */
export function offerUndo(id: string, run: Undo) {
  set(new Map(undos).set(id, run))
}

/** Takes the line back. Each works once, wherever it is used first: on the message or in Activity. */
export function runUndo(id: string) {
  const run = undos.get(id)
  if (!run) return
  const next = new Map(undos)
  next.delete(id)
  set(next)
  void run()
}

/** What they would bring back is gone (a backup replaced everything) */
export function clearUndos() {
  if (undos.size) set(new Map())
}

const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => listeners.delete(l)
}

/** The lines that can be taken back right now */
export const useUndos = () => useSyncExternalStore(subscribe, () => undos)
