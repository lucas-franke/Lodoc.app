import { useEffect, useRef, type RefObject } from 'react'
import { isTyping, menuOrDialogOpen } from '@/lib/keyboard'

/** The single keys that add something to the board (shown in the tool dock and the shortcut list) */
export const TOOL_KEYS = { note: 'N', text: 'T', sticky: 'S', image: 'I', frame: 'F', shape: 'D', arrow: 'A' } as const
export type Tool = keyof typeof TOOL_KEYS

export interface BoardShortcuts {
  undo: () => void
  redo: () => void
  selectAll: () => void
  duplicate: () => void
  /** Escape: leaves the arrow tool, or clears the selection; false if there was nothing to do */
  escape: () => boolean
  /** Shift+F10 or the menu key: the menu of the selection (or of the board) */
  openMenu: () => void
  tool: (tool: Tool) => void
}

/**
 * The board's keyboard shortcuts, in one place. They work while the board has the keyboard (focus on the board or
 * nowhere in particular), never while typing in a field or a card, and not while a menu or dialog is open.
 */
export function useBoardShortcuts(container: RefObject<HTMLDivElement | null>, actions: BoardShortcuts) {
  const ref = useRef(actions)
  useEffect(() => {
    ref.current = actions
  })

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || isTyping(e.target) || menuOrDialogOpen()) return
      const active = document.activeElement
      if (active && active !== document.body && !container.current?.contains(active)) return
      const a = ref.current
      const mod = e.ctrlKey || e.metaKey
      const key = e.key.toLowerCase()
      const run = (action: () => unknown) => {
        e.preventDefault()
        action()
      }
      if (mod && !e.altKey && key === 'z') run(e.shiftKey ? a.redo : a.undo)
      else if (mod && !e.altKey && !e.shiftKey && key === 'y') run(a.redo)
      else if (mod && !e.altKey && !e.shiftKey && key === 'a') run(a.selectAll)
      // (Ctrl+D would bookmark the page)
      else if (mod && !e.altKey && !e.shiftKey && key === 'd') run(a.duplicate)
      else if ((e.shiftKey && e.key === 'F10') || e.key === 'ContextMenu') run(a.openMenu)
      else if (e.key === 'Escape' && !mod) {
        if (a.escape()) e.preventDefault()
      } else if (!mod && !e.altKey && !e.shiftKey && !e.repeat) {
        const tool = (Object.keys(TOOL_KEYS) as Tool[]).find((t) => TOOL_KEYS[t].toLowerCase() === key)
        if (tool) run(() => a.tool(tool))
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [container])
}
