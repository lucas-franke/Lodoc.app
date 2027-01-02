import { NodeResizer, NodeToolbar, Position, useStore, type NodeProps } from '@xyflow/react'
import { Spline, Trash2 } from 'lucide-react'
import { Fragment, useRef } from 'react'
import type { BoardNode } from '@/db/schema'
import { useEditorSettings } from '@/lib/editor-settings'
import { cn } from '@/lib/utils'
import { severalSelected, useBoard } from '../board-context'
import { BoardToolbar, ToolbarButton, ToolbarDivider } from '../BoardToolbar'
import { ConnectHandles } from '../ConnectHandles'
import type { BoardFlowNode } from '../flow'
import { useFocusWhenEditing } from './use-focus-when-editing'

type TextItem = Extract<BoardNode, { type: 'text' }>

// Relative to the page text size from the Appearance panel (1rem by default: 16 / 24 / 36 px). On touch screens small
// text is at least 16px, or iOS zooms into the page when its field gets focus.
const SIZES = [
  { size: 's', label: 'Small text', glyph: 'S', className: 'text-[length:var(--page-text-size)] pointer-coarse:text-[length:max(16px,var(--page-text-size))]' },
  { size: 'm', label: 'Medium text', glyph: 'M', className: 'text-[length:calc(var(--page-text-size)*1.5)] leading-tight font-semibold tracking-tight' },
  { size: 'l', label: 'Large text', glyph: 'L', className: 'text-[length:calc(var(--page-text-size)*2.25)] leading-tight font-bold tracking-tight' },
] as const

const LINK = /(https?:\/\/[^\s<>"]+[^\s<>".,;:!?)\]'])/g

/** The text with its web addresses as links (opened in a new tab; nodrag, so clicking one doesn't start a drag) */
function Linked({ text }: { text: string }) {
  const parts = text.split(LINK)
  return parts.map((part, i) =>
    i % 2 === 1 ? (
      <a key={i} href={part} target="_blank" rel="noopener noreferrer" className="nodrag nopan break-all underline underline-offset-2">
        {part}
      </a>
    ) : (
      <Fragment key={i}>{part}</Fragment>
    ),
  )
}

/** A loose annotation that exists only on the canvas: plain text in three sizes, its web addresses as links. */
export function TextNode({ id, data, selected }: NodeProps<BoardFlowNode>) {
  const { text, size } = data as TextItem
  const board = useBoard()
  const editing = board.editingId === id
  const { spelling } = useEditorSettings()
  const textarea = useRef<HTMLTextAreaElement>(null)
  const sizeClass = SIZES.find((s) => s.size === size)?.className
  const several = useStore(severalSelected)
  useFocusWhenEditing(textarea, editing)

  return (
    <>
      <NodeResizer
        isVisible={selected && !editing}
        minWidth={80}
        minHeight={40}
        onResizeStart={board.beginInteraction}
        onResizeEnd={(_, box) => board.resizeEnd(id, box)}
      />
      <NodeToolbar isVisible={selected && !editing && !several} position={Position.Top}>
        <BoardToolbar label="Text">
          {SIZES.map((s) => (
            <ToolbarButton key={s.size} label={s.label} pressed={s.size === size} onClick={() => board.setTextSize(id, s.size)}>
              {s.glyph}
            </ToolbarButton>
          ))}
          <ToolbarDivider />
          <ToolbarButton label="Connect to…" icon={Spline} onClick={() => board.connectFrom(id)} />
          <ToolbarButton label="Delete" icon={Trash2} onClick={() => board.removeNodes([id])} />
        </BoardToolbar>
      </NodeToolbar>
      {!editing && <ConnectHandles />}
      <div
        data-testid="board-text"
        // Never cut off: the box has the height the text needed when it was written, and a larger text size or another
        // font can need more
        className={cn(
          'h-full w-full rounded-md border border-transparent p-2 text-foreground hover:border-border',
          selected && 'border-dashed border-ring/70',
        )}
        onDoubleClick={() => board.setEditingId(id)}
      >
        {editing ? (
          // nodrag / nowheel / nopan: typing, selecting text and scrolling must not move the canvas
          <textarea
            ref={textarea}
            aria-label="Text"
            spellCheck={spelling}
            placeholder="Type something…"
            defaultValue={text}
            className={cn('nodrag nowheel nopan h-full w-full resize-none bg-transparent font-page outline-none', sizeClass)}
            onChange={(e) => board.growText(id, e.currentTarget)}
            onBlur={(e) => board.commitText(id, e.currentTarget.value)}
            onKeyDown={(e) => e.key === 'Escape' && e.currentTarget.blur()}
          />
        ) : (
          <p className={cn('font-page break-words whitespace-pre-wrap', sizeClass)}>
            <Linked text={text} />
          </p>
        )}
      </div>
    </>
  )
}
