import { memo, useEffect, type MemoExoticComponent } from 'react'
import type { NoteEditor } from './NoteEditor'

// The editor is the bulk of the app's code, so it is its own chunk and the app shows up without it. It is fetched
// once the app is idle after starting, or as soon as the pointer or focus reaches a link to a note, so the first note
// doesn't wait for it.
let loaded: MemoExoticComponent<typeof NoteEditor> | null = null

export const loadEditor = () => import('./NoteEditor').then((m) => (loaded ??= memo(m.NoteEditor)))

/** The editor's component once it has arrived (null before) */
export const loadedEditor = () => loaded

// Without the network (and not cached yet) it can't be fetched ahead; opening a note tries again
const preloadEditor = () => void loadEditor().catch(() => undefined)

/** Fetches the editor once the app is idle, or on the way to a note if that comes first */
export function usePreloadEditor() {
  useEffect(() => {
    const idle = window.requestIdleCallback ?? ((fn: () => void) => window.setTimeout(fn, 1500))
    idle(preloadEditor)
    const stop = () => {
      document.removeEventListener('pointerover', onReach)
      document.removeEventListener('focusin', onReach)
    }
    const onReach = (e: Event) => {
      if (!(e.target as Element | null)?.closest?.('a[href^="#/note/"]')) return
      stop()
      preloadEditor()
    }
    document.addEventListener('pointerover', onReach, { passive: true })
    document.addEventListener('focusin', onReach)
    return stop
  }, [])
}
