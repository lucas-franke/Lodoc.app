import { FileText } from 'lucide-react'
import { useMemo } from 'react'
import { useNotes } from '@/db/lists'
import { noteTitle, sortNotes } from '@/db/notes'
import type { Note } from '@/db/schema'
import { linkedNoteIds } from '@/lib/note-text'

/** The notes a note links to, looked up once per saved state of it (a saved note is a new object, db/lists.ts) */
const links = new WeakMap<Note, Set<string>>()
function linksOf(note: Note) {
  let ids = links.get(note)
  if (!ids) links.set(note, (ids = linkedNoteIds(note)))
  return ids
}

/** "Linked from": the notes that link to this one, under its text. */
export function NoteBacklinks({ noteId }: { noteId: string }) {
  const notes = useNotes()
  const from = useMemo(() => sortNotes((notes ?? []).filter((n) => n.id !== noteId && linksOf(n).has(noteId))), [notes, noteId])
  if (!from.length) return null
  return (
    <section aria-label="Linked from" className="mt-10 border-t px-(--page-gutter) pt-4">
      <h2 className="mb-2 text-xs font-medium text-muted-foreground">Linked from</h2>
      <ul className="space-y-1">
        {from.map((n) => (
          <li key={n.id}>
            <a
              href={`#/note/${encodeURIComponent(n.id)}`}
              className="inline-flex items-center gap-1.5 rounded text-sm outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring/60"
            >
              <FileText aria-hidden className="size-4 text-muted-foreground" />
              {noteTitle(n)}
            </a>
          </li>
        ))}
      </ul>
    </section>
  )
}
