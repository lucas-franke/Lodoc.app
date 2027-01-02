import type { BlockNoteEditor } from '@blocknote/core'

// What items of the "/" menu do, without the menu itself (slash-items.tsx). Loosely typed: nothing here depends on the
// note schema beyond the blocks named below.
type Editor = BlockNoteEditor<any, any, any> // eslint-disable-line @typescript-eslint/no-explicit-any
type TextBlock = { type: string; props?: Record<string, unknown> }

const heading = (level: number, isToggleable = false): TextBlock => ({ type: 'heading', props: { level, isToggleable } })

/** The items that are a kind of line, by BlockNote's key: what a line becomes */
export const LINE_BLOCKS: Record<string, TextBlock> = {
  heading: heading(1),
  heading_2: heading(2),
  heading_3: heading(3),
  heading_4: heading(4),
  heading_5: heading(5),
  heading_6: heading(6),
  toggle_heading: heading(1, true),
  toggle_heading_2: heading(2, true),
  toggle_heading_3: heading(3, true),
  quote: { type: 'quote' },
  toggle_list: { type: 'toggleListItem' },
  numbered_list: { type: 'numberedListItem' },
  bullet_list: { type: 'bulletListItem' },
  check_list: { type: 'checkListItem' },
  paragraph: { type: 'paragraph' },
  code_block: { type: 'codeBlock' },
}

/**
 * "/h3" typed in front of a line turns that line into a heading, as its text is what was meant. False, with nothing
 * done, anywhere else: in an empty line, or further into the text, where the menu adds a new block below.
 */
export function convertLine(editor: Editor, to: TextBlock): boolean {
  const { selection } = editor.prosemirrorState
  const { block } = editor.getTextCursorPosition()
  if (!selection.empty || selection.$from.parentOffset > 0 || !Array.isArray(block.content) || !block.content.length) return false
  editor.updateBlock(block, to)
  editor.setTextCursorPosition(block.id, 'start')
  return true
}

/**
 * Puts a date in at the cursor. On a line of its own it starts an entry: an empty bullet follows, with the cursor in
 * it. Within a text, and in a list, it is just the date.
 */
export function insertDate(editor: Editor, text: string) {
  const { block } = editor.getTextCursorPosition()
  const ownLine = Array.isArray(block.content) && !block.content.length && !/ListItem$/.test(block.type)
  if (!ownLine) return editor.insertInlineContent(text)
  editor.transact(() => {
    editor.updateBlock(block, { content: text })
    const [bullet] = editor.insertBlocks([{ type: 'bulletListItem' }], block, 'after')
    editor.setTextCursorPosition(bullet, 'start')
  })
}
