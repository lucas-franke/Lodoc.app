import { useSyncExternalStore } from 'react'
import { z } from 'zod'

// Settings › Editor: how writing works on this device, and how dates and times are written everywhere in Lodoc. Kept in
// this browser like the look, and part of a backup's settings. lib/format.ts writes the dates, editor/arrows.ts asks
// for the arrows. Which template Today's journal starts from is kept with the template itself (Note.journalTemplate).

/** Ways to write a day, named like Moment's formats; the month's name is English, like the rest of the interface */
export const DATE_FORMATS = ['D MMM YYYY', 'MMM D, YYYY', 'DD.MM.YYYY', 'DD/MM/YYYY', 'MM/DD/YYYY', 'YYYY-MM-DD'] as const
export type DateFormat = (typeof DATE_FORMATS)[number]
export type Clock = '24' | '12'

const schema = z.object({
  dateFormat: z.enum(DATE_FORMATS).catch('D MMM YYYY'),
  clock: z.enum(['24', '12']).catch('24'),
  /** -> becomes → while typing */
  arrows: z.boolean().catch(true),
  /** The browser's red lines under words it doesn't know, in notes and the texts on boards */
  spelling: z.boolean().catch(true),
})
export type EditorSettings = z.infer<typeof schema>

/** Saved settings (this browser's or a backup's), with the default for everything missing or unknown */
export const parseEditorSettings = (saved: unknown): EditorSettings => schema.parse(saved && typeof saved === 'object' ? saved : {})
export const DEFAULT_EDITOR_SETTINGS = parseEditorSettings({})

const KEY = 'lodoc:editor'

function read(): EditorSettings {
  try {
    return parseEditorSettings(JSON.parse(localStorage.getItem(KEY) ?? '{}'))
  } catch {
    return DEFAULT_EDITOR_SETTINGS
  }
}

let current = read()
const listeners = new Set<() => void>()

function show(next: EditorSettings) {
  current = next
  listeners.forEach((l) => l())
}

export const getEditorSettings = () => current

export function updateEditorSettings(patch: Partial<EditorSettings>) {
  const next = { ...current, ...patch }
  try {
    localStorage.setItem(KEY, JSON.stringify(next))
  } catch {
    // Not remembered, but still used for this visit
  }
  show(next)
}

// Another tab changed them
if (typeof window !== 'undefined') window.addEventListener('storage', (e) => e.key === KEY && show(read()))

/** The settings, kept current. A page with dates calls it too, so they change with the setting while Settings is open over it */
export function useEditorSettings(): EditorSettings {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => void listeners.delete(l)
    },
    () => current,
  )
}
