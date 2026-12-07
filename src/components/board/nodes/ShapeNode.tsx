import { NodeResizer, NodeToolbar, Position, useStore, type NodeProps } from '@xyflow/react'
import { Pencil, Spline, Trash2 } from 'lucide-react'
import { useRef } from 'react'
import type { BoardNode } from '@/db/schema'
import { cn } from '@/lib/utils'
import { severalSelected, useBoard } from '../board-context'
import { BoardToolbar, ColorSwatches, ToolbarButton, ToolbarDivider } from '../BoardToolbar'
import { ConnectHandles } from '../ConnectHandles'
import type { BoardFlowNode } from '../flow'
import { SHAPES, drawShape } from '../shapes'
import { ShapeSvg } from '../ShapeGlyph'
import { useFocusWhenEditing } from './use-focus-when-editing'

type ShapeItem = Extract<BoardNode, { type: 'shape' }>

/**
 * A diagram shape: a flowchart box, decision, database, a UML actor, package, comment, lifeline… with text inside
 * (an actor's name goes under it). Double-click to write in it. Its colour is one of the board's pastels, or none.
 */
export function ShapeNode({ id, data, selected, width, height }: NodeProps<BoardFlowNode>) {
  const { shape, text, color } = data as ShapeItem
  const w = width ?? data.width
  const h = height ?? data.height
  const board = useBoard()
  const editing = board.editingId === id
  const several = useStore(severalSelected)
  const field = useRef<HTMLTextAreaElement>(null)
  useFocusWhenEditing(field, editing)
  const info = SHAPES[shape]
  const box = drawShape(shape, w, h).text

  return (
    <>
      <NodeResizer
        isVisible={selected && !editing}
        minWidth={info.noText ? 16 : 40}
        minHeight={info.noText ? 16 : 30}
        keepAspectRatio={info.noText}
        onResizeStart={board.beginInteraction}
        onResizeEnd={(_, b) => board.resizeEnd(id, b)}
      />
      <NodeToolbar isVisible={selected && !editing && !several} position={Position.Top}>
        <BoardToolbar label={info.label}>
          {shape !== 'start' && shape !== 'end' && (
            <>
              <ColorSwatches value={color} none onChange={(c) => board.setColor(id, c)} />
              <ToolbarDivider />
            </>
          )}
          {!info.noText && <ToolbarButton label="Edit text" icon={Pencil} onClick={() => board.setEditingId(id)} />}
          <ToolbarButton label="Connect to…" icon={Spline} onClick={() => board.connectFrom(id)} />
          <ToolbarButton label="Delete" icon={Trash2} onClick={() => board.removeNodes([id])} />
        </BoardToolbar>
      </NodeToolbar>
      {!editing && <ConnectHandles />}
      <div
        data-testid="board-shape"
        data-shape={shape}
        data-color={color}
        className={cn('board-shape relative h-full w-full', color && 'board-color', selected && 'board-shape-selected')}
        onDoubleClick={() => !info.noText && board.setEditingId(id)}
      >
        <ShapeSvg kind={shape} w={w} h={h} className="absolute inset-0" />
        {!info.noText && (
          <div
            className={cn('board-shape-text absolute flex items-center justify-center text-center', shape === 'package' || shape === 'comment' ? 'items-start justify-start text-left' : '')}
            style={{ left: box.x, top: box.y, width: box.width, height: box.height }}
          >
            {editing ? (
              // nodrag / nowheel / nopan: typing, selecting text and scrolling must not move the canvas
              <textarea
                ref={field}
                aria-label={info.label}
                placeholder="Text"
                defaultValue={text}
                rows={Math.max(1, text.split('\n').length)}
                className={cn(
                  'nodrag nowheel nopan max-h-full w-full resize-none bg-transparent outline-none placeholder:text-current/45',
                  shape === 'package' || shape === 'comment' ? 'text-left' : 'text-center',
                )}
                onBlur={(e) => board.commitText(id, e.currentTarget.value)}
                onKeyDown={(e) => {
                  // Enter finishes (Shift+Enter: a new line), like naming a frame
                  if (e.key === 'Escape' || (e.key === 'Enter' && !e.shiftKey)) {
                    e.preventDefault()
                    e.currentTarget.blur()
                  }
                }}
              />
            ) : (
              <p className="max-h-full overflow-hidden break-words whitespace-pre-wrap">
                {text || (selected ? <span className="opacity-45">Double-click to write</span> : null)}
              </p>
            )}
          </div>
        )}
      </div>
    </>
  )
}
