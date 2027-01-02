import type { BlockNoteEditor } from '@blocknote/core'
import { filterSuggestionItems, insertOrUpdateBlockForSlashMenu } from '@blocknote/core/extensions'
import { getDefaultReactSlashMenuItems, type DefaultReactSuggestionItem } from '@blocknote/react'
import { CalendarDays, Clock, Lightbulb } from 'lucide-react'
import { formatDate, formatDateTime } from '@/lib/format'
import type { editorSchema } from './schema'
import { convertLine, insertDate, LINE_BLOCKS } from './slash-actions'

export type Editor = BlockNoteEditor<typeof editorSchema.blockSchema, typeof editorSchema.inlineContentSchema, typeof editorSchema.styleSchema>

/** The "/" menu: BlockNote's own items with a callout after the quote, and the date and time */
function allItems(editor: Editor, pickImages?: () => void): DefaultReactSuggestionItem[] {
  // BlockNote's code block promises syntax highlighting, which Lodoc doesn't load
  const codeTitle = editor.dictionary.slash_menu.code_block.title
  const imageTitle = editor.dictionary.slash_menu.image.title
  const items = getDefaultReactSlashMenuItems(editor).map((original) => {
    // In front of a line that has text, the line becomes what was chosen
    const line = LINE_BLOCKS[(original as { key?: string }).key ?? '']
    const item = line ? { ...original, onItemClick: () => void (convertLine(editor, line) || original.onItemClick()) } : original
    if (item.title === codeTitle) return { ...item, subtext: 'Code or a snippet' }
    if (item.title === imageTitle && pickImages) return { ...item, onItemClick: pickImages }
    return item
  })
  const callout: DefaultReactSuggestionItem = {
    title: 'Callout',
    subtext: 'A box that stands out, for a tip or a warning',
    aliases: ['callout', 'box', 'note', 'tip', 'warning', 'info', 'aside'],
    group: 'Basic blocks',
    icon: <Lightbulb size={18} />,
    onItemClick: () => void (convertLine(editor, { type: 'callout' }) || insertOrUpdateBlockForSlashMenu(editor, { type: 'callout' })),
  }
  const quote = items.findIndex((item) => item.title === editor.dictionary.slash_menu.quote.title)
  items.splice(quote + 1, 0, callout)
  const now = new Date()
  const date = (title: string, text: string, aliases: string[], icon: DefaultReactSuggestionItem['icon']): DefaultReactSuggestionItem => ({
    title,
    subtext: text,
    aliases,
    group: 'Date and time',
    icon,
    onItemClick: () => insertDate(editor, text),
  })
  return [
    ...items,
    date('Today', formatDate(now), ['date', 'day'], <CalendarDays size={18} />),
    date('Now', formatDateTime(now), ['timestamp', 'time', 'date and time'], <Clock size={18} />),
  ]
}

/** The items matching what was typed after "/", without their keyboard shortcuts, which crowd the list (they are in
    lib/shortcuts.ts instead); `brief` (phones) leaves out the line under each name, so more fit above the keyboard.
    `pickImages` (touch screens) is what Image does instead of adding an empty image with a panel to fill it */
export function slashItems(editor: Editor, query: string, { brief = false, pickImages }: { brief?: boolean; pickImages?: () => void } = {}) {
  return filterSuggestionItems(allItems(editor, pickImages), query).map((item) => ({
    ...item,
    badge: undefined,
    subtext: brief ? undefined : item.subtext,
  }))
}
