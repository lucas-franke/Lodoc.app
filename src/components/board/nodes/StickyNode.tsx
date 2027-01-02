import { NodeResizer, NodeToolbar, Position, useStore, type NodeProps } from '@xyflow/react'
import { Pencil, Spline, Trash2 } from 'lucide-react'
import { useRef, type CSSProperties } from 'react'
import type { BoardNode } from '@/db/schema'
import { useEditorSettings } from '@/lib/editor-settings'
import { cn } from '@/lib/utils'
import { severalSelected, useBoard } from '../board-context'
import { BoardToolbar, ColorSwatches, ToolbarButton, ToolbarDivider } from '../BoardToolbar'
import { ConnectHandles } from '../ConnectHandles'
import type { BoardFlowNode } from '../flow'
import { tiltOf } from '../geometry'
import { useFocusWhenEditing } from './use-focus-when-editing'

type StickyItem = Extract<BoardNode, { type: 'sticky' }>

/**
 * A sticky note: a short thought on a square of coloured paper, which lives only on the board (a note card shows a
 * real note). The text grows and shrinks with the paper. Double-click to write on it; an empty one stays, since the
 * paper itself says something.
 */
export function StickyNode({ id, data, selected }: NodeProps<BoardFlowNode>) {
  const { text, color } = data as StickyItem
  const board = useBoard()
  const editing = board.editingId === id
  const { spelling } = useEditorSettings()
  const several = useStore(severalSelected)
  const field = useRef<HTMLTextAreaElement>(null)
  useFocusWhenEditing(field, editing)

  return (
    <>
      <NodeResizer
        isVisible={selected && !editing}
        minWidth={120}
        minHeight={120}
        onResizeStart={board.beginInteraction}
        onResizeEnd={(_, box) => board.resizeEnd(id, box)}
      />
      <NodeToolbar isVisible={selected && !editing && !several} position={Position.Top}>
        <BoardToolbar label="Sticky note">
          <ColorSwatches value={color} onChange={(c) => c && board.setColor(id, c)} />
          <ToolbarDivider />
          <ToolbarButton label="Write on it" icon={Pencil} onClick={() => board.setEditingId(id)} />
          <ToolbarButton label="Connect to…" icon={Spline} onClick={() => board.connectFrom(id)} />
          <ToolbarButton label="Delete" icon={Trash2} onClick={() => board.removeNodes([id])} />
        </BoardToolbar>
      </NodeToolbar>
      {!editing && <ConnectHandles />}
      <div
        data-testid="board-sticky"
        data-color={color}
        className={cn('board-sticky board-color h-full w-full', selected && 'board-sticky-selected')}
        // Friendly sets it down slightly askew, like a Polaroid (elements.css)
        style={{ '--tilt': tiltOf(id) } as CSSProperties}
        onDoubleClick={() => board.setEditingId(id)}
      >
        {editing ? (
          // nodrag / nowheel / nopan: typing, selecting text and scrolling must not move the canvas
          <textarea
            ref={field}
            aria-label="Sticky note"
            spellCheck={spelling}
            placeholder="Write something…"
            defaultValue={text}
            className="board-sticky-text nodrag nowheel nopan h-full w-full resize-none bg-transparent outline-none placeholder:text-current/45"
            onBlur={(e) => board.commitText(id, e.currentTarget.value)}
            onKeyDown={(e) => e.key === 'Escape' && e.currentTarget.blur()}
          />
        ) : (
          <p className="board-sticky-text h-full overflow-hidden break-words whitespace-pre-wrap">
            {text || <span className="opacity-45">{selected ? 'Double-click to write' : ''}</span>}
          </p>
        )}
      </div>
    </>
  )
}
