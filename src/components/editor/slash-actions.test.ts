import { BlockNoteEditor } from '@blocknote/core'
import { describe, expect, it } from 'vitest'
import { convertLine, LINE_BLOCKS } from './slash-actions'

/** An editor without a page, with the cursor `at` the start or end of its first line */
function editorWith(type: string, text: string, at: 'start' | 'end' = 'start') {
  const options = { _headless: true, initialContent: [{ type: type as 'paragraph', content: text }, { type: 'paragraph', content: 'Below' }] }
  const editor = BlockNoteEditor.create(options as object)
  editor.setTextCursorPosition(editor.document[0], at)
  return editor
}
const lines = (editor: BlockNoteEditor) =>
  editor.document.map((b) => `${b.type}${'level' in b.props ? b.props.level : ''}: ${(b.content as { text: string }[]).map((c) => c.text).join('')}`)

describe('a block chosen in front of a line', () => {
  it('turns the line into it and keeps the text', () => {
    for (const [key, to] of Object.entries(LINE_BLOCKS)) {
      const editor = editorWith('paragraph', 'Plan')
      expect(convertLine(editor, to), key).toBe(true)
      expect(editor.document[0].type, key).toBe(to.type)
      expect(editor.document[0].props, key).toMatchObject(to.props ?? {})
      expect(lines(editor)[0], key).toMatch(/: Plan$/)
    }
  })
  it('turns a toggle heading into a plain one', () => {
    const editor = editorWith('paragraph', 'Plan')
    convertLine(editor, LINE_BLOCKS.toggle_heading_2)
    convertLine(editor, LINE_BLOCKS.heading_3)
    expect(editor.document[0].props).toMatchObject({ level: 3, isToggleable: false })
  })
  it('leaves an empty line, and text before the cursor, to the menu', () => {
    for (const editor of [editorWith('paragraph', ''), editorWith('paragraph', 'Plan', 'end')]) {
      const before = lines(editor)
      expect(convertLine(editor, LINE_BLOCKS.heading_3)).toBe(false)
      expect(lines(editor)).toEqual(before)
    }
  })
})
