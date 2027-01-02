import { notify } from '@/lib/notify'
import type { Editor } from './slash-items'

type Block = Editor['document'][number]

/**
 * Puts images into the note, one below the other, and fills them in as they are read. They go beside `at`; an empty
 * line (or an image without a picture yet) is filled with the first one instead of being left next to it. Returns
 * the blocks, in order.
 */
export function insertImages(editor: Editor, files: File[], at: Block, placement: 'before' | 'after' = 'after'): Block[] {
  const blocks: Block[] = []
  let ref = at
  editor.transact(() => {
    for (const file of files) {
      const image = { type: 'image' as const, props: { name: file.name } }
      const empty = ref.type === 'image' ? !ref.props.url && !blocks.length : Array.isArray(ref.content) && ref.content.length === 0
      ref = empty ? editor.updateBlock(ref, image) : editor.insertBlocks([image], ref, placement)[0]
      placement = 'after'
      blocks.push(ref)
    }
  })
  void fill(editor, files, blocks.map((b) => b.id))
  return blocks
}

/** One after another: a phone's photos are large, and reading many at once takes a lot of memory */
async function fill(editor: Editor, files: File[], ids: string[]) {
  for (const [i, file] of files.entries()) {
    try {
      const url = (await editor.uploadFile!(file, ids[i])) as string
      // Deleted, or undone, while it was read
      if (editor.getBlock(ids[i])) editor.updateBlock(ids[i], { type: 'image', props: { url } })
    } catch {
      if (editor.getBlock(ids[i])) editor.removeBlocks([ids[i]])
      notify(`"${file.name || 'The image'}" could not be added`, { level: 'error' })
    }
  }
}

/** The cursor in the line below the images, so you can go on writing; at the end of the note that line is made */
export function cursorBelow(editor: Editor, id: string) {
  const image = editor.getBlock(id)
  if (!image) return
  // In a list the image belongs to an item (list-images.ts): on with the next item, or a new one
  const parent = editor.getParentBlock(image)
  const line = (parent ? editor.getNextBlock(parent) : undefined) ?? editor.getNextBlock(image)
  if (line && Array.isArray(line.content)) return editor.setTextCursorPosition(line, 'start')
  if (line) return
  const type = parent && /ListItem$/.test(parent.type) ? (parent.type as 'bulletListItem') : 'paragraph'
  editor.setTextCursorPosition(editor.insertBlocks([{ type }], parent ?? image, 'after')[0], 'start')
}
