import { NodeResizer, NodeToolbar, Position, useStore, type NodeProps } from '@xyflow/react'
import { Pencil, Spline, Trash2 } from 'lucide-react'
import { useLayoutEffect, useRef, useState } from 'react'
import type { BoardNode } from '@/db/schema'
import { cn } from '@/lib/utils'
import { severalSelected, useBoard } from '../board-context'
import { BoardToolbar, ColorSwatches, ToolbarButton, ToolbarDivider } from '../BoardToolbar'
import { ConnectHandles } from '../ConnectHandles'
import type { BoardFlowNode } from '../flow'
import { classNameLines } from '../shapes'
import { useFocusWhenEditing } from './use-focus-when-editing'

type ClassItem = Extract<BoardNode, { type: 'class' }>
type Section = 'name' | 'attributes' | 'methods'
const SECTIONS: Section[] = ['name', 'attributes', 'methods']
const PLACEHOLDERS: Record<Section, string> = {
  name: 'ClassName',
  attributes: '+ attribute: Type',
  methods: '+ operation(): Type',
}
const SECTION_NAMES: Record<Section, string> = { name: 'Class name', attributes: 'Attributes', methods: 'Operations' }

/**
 * A UML class: its name (a «stereotype» line may come first, and is shown small above it), then its attributes and
 * its operations, one per line. Double-click a part to edit it; Tab goes on to the next part, Escape finishes. The box
 * grows with its text.
 */
export function ClassNode({ id, data, selected, height }: NodeProps<BoardFlowNode>) {
  const item = data as ClassItem
  const board = useBoard()
  const editing = board.editingId === id
  const several = useStore(severalSelected)
  const [section, setSection] = useState<Section>('name')
  // Tab moves to the next part: the field's blur that follows must not end editing
  const switching = useRef(false)
  const field = useRef<HTMLTextAreaElement>(null)
  const content = useRef<HTMLDivElement>(null)
  useFocusWhenEditing(field, editing)
  // Tab to the next part: its field takes the cursor
  useLayoutEffect(() => {
    if (editing) field.current?.focus()
  }, [section, editing])

  // The box grows when its text needs more room (never shrinks on its own; resize it to make it smaller)
  const h = height ?? item.height
  useLayoutEffect(() => {
    const el = content.current
    if (!el) return
    const needed = Math.ceil(el.scrollHeight) + 2
    if (needed > h) board.growTo(id, needed)
  })

  const edit = (s: Section) => {
    setSection(s)
    board.setEditingId(id)
  }

  const save = (s: Section, value: string) => {
    const next = s === 'name' ? value.trim() : value.replace(/\s+$/, '')
    if (next !== item[s]) board.updateNode(id, (d) => (d.type === 'class' ? { ...d, [s]: next } : d))
  }

  const part = (s: Section) => {
    if (editing && section === s) {
      return (
        <textarea
          key={s}
          ref={field}
          aria-label={SECTION_NAMES[s]}
          placeholder={PLACEHOLDERS[s]}
          defaultValue={item[s]}
          rows={Math.max(1, item[s].split('\n').length + (s === 'name' ? 0 : 1))}
          className={cn(
            'nodrag nowheel nopan block w-full resize-none bg-transparent outline-none placeholder:text-current/40',
            s === 'name' ? 'text-center font-semibold' : 'board-class-members',
          )}
          onBlur={(e) => {
            save(s, e.currentTarget.value)
            if (switching.current) switching.current = false
            else board.setEditingId(null)
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape' || (s === 'name' && e.key === 'Enter' && !e.shiftKey)) {
              e.preventDefault()
              e.currentTarget.blur()
            } else if (e.key === 'Tab') {
              const next = SECTIONS[SECTIONS.indexOf(s) + (e.shiftKey ? -1 : 1)]
              if (!next) return
              e.preventDefault()
              switching.current = true
              e.currentTarget.blur()
              setSection(next)
            }
          }}
        />
      )
    }
    if (s === 'name') {
      const lines = classNameLines(item.name)
      return (
        <div className="text-center">
          {lines.length ? (
            lines.map((l, i) => (
              <div key={i} className={l.stereotype ? 'text-[0.85em] font-normal italic opacity-75' : 'font-semibold break-words'}>
                {l.text}
              </div>
            ))
          ) : (
            <div className="font-semibold opacity-45">{selected ? 'ClassName' : 'Class'}</div>
          )}
        </div>
      )
    }
    return item[s] ? (
      <div className="board-class-members break-words whitespace-pre-wrap">{item[s]}</div>
    ) : (
      // An empty part keeps a line's height, as in UML
      <div className="board-class-members opacity-40">{selected ? PLACEHOLDERS[s] : ' '}</div>
    )
  }

  return (
    <>
      <NodeResizer isVisible={selected && !editing} minWidth={100} minHeight={60} onResizeStart={board.beginInteraction} onResizeEnd={(_, b) => board.resizeEnd(id, b)} />
      <NodeToolbar isVisible={selected && !editing && !several} position={Position.Top}>
        <BoardToolbar label="Class">
          <ColorSwatches value={item.color} none onChange={(c) => board.setColor(id, c)} />
          <ToolbarDivider />
          <ToolbarButton label="Edit class" icon={Pencil} onClick={() => edit('name')} />
          <ToolbarButton label="Connect to…" icon={Spline} onClick={() => board.connectFrom(id)} />
          <ToolbarButton label="Delete" icon={Trash2} onClick={() => board.removeNodes([id])} />
        </BoardToolbar>
      </NodeToolbar>
      {!editing && <ConnectHandles />}
      <div
        data-testid="board-class"
        data-color={item.color}
        className={cn('board-class h-full w-full overflow-hidden', item.color && 'board-color', selected && 'board-class-selected')}
      >
        <div ref={content}>
          {SECTIONS.map((s) => (
            <div key={s} className="board-class-part" onDoubleClick={() => edit(s)}>
              {part(s)}
            </div>
          ))}
        </div>
      </div>
    </>
  )
}
