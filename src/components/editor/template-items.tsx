import { filterSuggestionItems } from '@blocknote/core/extensions'
import type { DefaultReactSuggestionItem } from '@blocknote/react'
import { LayoutTemplate } from 'lucide-react'
import { db } from '@/db/db'
import { addNoteTag, sortNotes } from '@/db/notes'
import type { StoredBlock } from '@/db/schema'
import { filledContent, isTemplate, templateName } from '@/lib/templates'
import type { Editor } from './slash-items'

/** The blocks without their ids, which the copy in this note gets anew */
const withoutIds = (blocks: StoredBlock[]): unknown[] =>
  blocks.map((block) => {
    const { id: _id, children, ...rest } = block as StoredBlock & { id?: string; children?: StoredBlock[] }
    return { ...rest, children: withoutIds(children ?? []) }
  })

/** Your own templates in the "/" menu: one is put in at the cursor, filled in for this note (Obsidian's "Insert template") */
export async function templateItems(editor: Editor, query: string, note: { noteId: string; title: string }): Promise<DefaultReactSuggestionItem[]> {
  const templates = sortNotes(await db.notes.filter((n) => n.id !== note.noteId && isTemplate(n)).toArray())
  const items = templates.map((template) => ({
    title: templateName(template),
    aliases: ['template', 'insert template'],
    group: 'Your templates',
    icon: <LayoutTemplate size={18} />,
    onItemClick: async () => {
      const blocks = withoutIds(await filledContent(template, note.title))
      const at = editor.getTextCursorPosition().block
      const empty = Array.isArray(at.content) && at.content.length === 0 && !at.children.length
      if (blocks.length) {
        if (empty) editor.replaceBlocks([at], blocks as never)
        else editor.insertBlocks(blocks as never, at, 'after')
      }
      for (const tag of template.tags) await addNoteTag(note.noteId, tag)
    },
  }))
  return filterSuggestionItems(items, query)
}
