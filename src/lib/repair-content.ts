import type { StoredBlock } from '@/db/schema'

type Inline = { type?: string; props?: { title?: string } }
type Block = { type?: string; content?: unknown; children?: unknown[] }

/**
 * Content the editor can open. Markdown imports once turned a [[Name]] inside a code block into a note link, but code
 * holds only text, and the editor refuses the whole note over it: such a link is text again. Anything else comes
 * back as it is (the same array when there is nothing to repair).
 */
export function repairContent(content: StoredBlock[]): StoredBlock[] {
  let changed = false
  const repair = (blocks: unknown[]): unknown[] =>
    (blocks as Block[]).map((block) => {
      const before = changed
      changed = false
      let next = block
      if (block.type === 'codeBlock' && Array.isArray(block.content) && (block.content as Inline[]).some((i) => i.type === 'noteLink')) {
        changed = true
        next = {
          ...block,
          content: (block.content as Inline[]).map((i) => (i.type === 'noteLink' ? { type: 'text', text: `[[${i.props?.title || 'Untitled'}]]`, styles: {} } : i)),
        }
      }
      if (block.children?.length) {
        const children = repair(block.children)
        if (changed) next = { ...next, children }
      }
      const result = changed ? next : block
      changed ||= before
      return result
    })
  const repaired = repair(content)
  return changed ? (repaired as StoredBlock[]) : content
}
