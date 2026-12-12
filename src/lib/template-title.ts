import { useSyncExternalStore } from 'react'
import type { Note } from '@/db/schema'
import { openNote } from '@/hooks/useRoute'
import { asksForTitle, createFromNote, templateName } from './templates'

// Some templates need the new note's title before they can be filled in ("# {{title}}"). Any menu can start a note
// from one; App shows the dialog that asks (components/TemplateTitleDialog).

type Request = { templateId: string; name: string; folderId: string | null }
let request: Request | null = null
const listeners = new Set<() => void>()
function set(next: Request | null) {
  request = next
  listeners.forEach((l) => l())
}

/** A new note from one of your own templates, opened: at once, or after asking for its title */
export async function newFromOwnTemplate(template: Note, folderId: string | null = null) {
  if (asksForTitle(template)) set({ templateId: template.id, name: templateName(template), folderId })
  else openNote(await createFromNote(template.id, folderId))
}

/** The dialog's answer: a title (may be empty), or null when it was closed */
export async function answerTemplateTitle(title: string | null) {
  const asked = request
  set(null)
  if (asked && title !== null) openNote(await createFromNote(asked.templateId, asked.folderId, title))
}

export function useTemplateTitleRequest() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => request,
  )
}
