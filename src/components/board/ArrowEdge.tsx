import { BaseEdge, EdgeLabelRenderer, useInternalNode, useReactFlow, type EdgeProps, type InternalNode } from '@xyflow/react'
import { ArrowLeftRight, Check, ChevronDown, Spline, Tag, Trash2 } from 'lucide-react'
import { useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { Tip } from '@/components/Tip'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { ARROW_HEADS, type ArrowHead, type BoardNode, type LineStyle } from '@/db/schema'
import { cn } from '@/lib/utils'
import { useBoard } from './board-context'
import { BoardToolbar, ToolbarButton } from './BoardToolbar'
import type { BoardFlowEdge } from './flow'
import { curvedArrow, marker, straightArrow, type ArrowEnds, type Marker, type Point, type Rect } from './geometry'
import { ARROW_HEAD_NAMES, LINE_STYLE_NAMES, RELATIONS, arrowStyle, attachBox, dashOf, relationOf, shapeOutline, type ArrowStyle } from './shapes'

/**
 * The selected arrow's toolbar, label field and end grips lie above the items (a selected item is lifted to 1000):
 * on a short arrow they would otherwise be hidden under the items it joins
 */
const ON_TOP = 2000

function box(node: InternalNode): Rect {
  const { x, y } = node.internals.positionAbsolute
  const rect = { x, y, width: node.measured.width ?? node.width ?? 0, height: node.measured.height ?? node.height ?? 0 }
  const data = node.data as BoardNode
  return data.type === 'shape' ? attachBox(data.shape, rect) : rect
}

/** The outline of the item an arrow attaches to (an ellipse or diamond is met where it is drawn) */
const outlineOf = (node: InternalNode) => {
  const data = node.data as BoardNode
  return data.type === 'shape' ? shapeOutline(data.shape) : 'rect'
}

/** An arrow end, drawn: filled with the line's colour, hollow (filled with the canvas), or a stroke only */
export function MarkerPath({ m, color, width = 1.5 }: { m: Marker | null; color: string; width?: number }) {
  if (!m) return null
  return (
    <path
      d={m.d}
      className="pointer-events-none"
      style={{
        fill: m.fill === 'solid' ? color : m.fill === 'hollow' ? 'var(--background)' : 'none',
        stroke: m.fill === 'solid' ? 'none' : color,
        strokeWidth: width,
        strokeLinejoin: 'round',
      }}
    />
  )
}

/** A small picture of an arrow style, for the relation menu */
export function RelationGlyph({ style }: { style: ArrowStyle }) {
  const head = marker(style.head, { x: 50, y: 8 }, 0, 10)
  const tail = marker(style.tail, { x: 4, y: 8 }, Math.PI, 10)
  return (
    <svg aria-hidden width={54} height={16} viewBox="0 0 54 16" className="size-auto shrink-0 overflow-visible text-foreground/80">
      <path d={`M ${tail.base.x},8 L ${head.base.x},8`} stroke="currentColor" strokeWidth={1.5} strokeDasharray={dashOf(style.line)} />
      <MarkerPath m={head.marker} color="currentColor" width={1.4} />
      <MarkerPath m={tail.marker} color="currentColor" width={1.4} />
    </svg>
  )
}

type End = 'source' | 'target'

/** The item under the pointer that an arrow's end can be attached to (not the item at its other end) */
function itemAt(e: ReactPointerEvent, other: string): string | null {
  for (const el of document.elementsFromPoint(e.clientX, e.clientY)) {
    const id = el.closest<HTMLElement>('.react-flow__node[data-id]')?.dataset.id
    if (id && id !== other) return id
  }
  return null
}

/**
 * An arrow between the edges of two items: straight, attached wherever the line between their middles leaves them
 * (so it never takes a detour when items move), or gently curved. Double-click it to label it. When selected, a small
 * toolbar offers label, shape, reverse and delete, and a dot on each end can be dragged onto another item.
 */
export function ArrowEdge({ id, source, target, data, selected }: EdgeProps<BoardFlowEdge>) {
  const board = useBoard()
  const rf = useReactFlow()
  const from = useInternalNode(source)
  const to = useInternalNode(target)
  // An end being dragged to another item: where it is now
  const [moving, setMoving] = useState<{ end: End; point: Point } | null>(null)
  const highlighted = useRef<Element | null>(null)
  if (!from || !to) return null

  const a = box(from)
  const b = box(to)
  const curved = data?.shape === 'curved'
  const style = arrowStyle(data)
  const ends: ArrowEnds = { head: style.head, tail: style.tail, fromOutline: outlineOf(from), toOutline: outlineOf(to) }
  const arrow = moving
    ? moving.end === 'target'
      ? straightArrow(a, { ...moving.point, width: 0, height: 0 }, undefined, { ...ends, toOutline: 'rect' })
      : straightArrow({ ...moving.point, width: 0, height: 0 }, b, undefined, { ...ends, fromOutline: 'rect' })
    : curved
      ? curvedArrow(a, b, undefined, ends)
      : straightArrow(a, b, undefined, ends)

  const label = data?.label ?? ''
  const editing = board.editingId === id
  const color = selected || moving ? 'var(--ring)' : 'var(--muted-foreground)'
  const relation = relationOf(style)

  /** The item an end would attach to is lit up while the end is over it */
  const highlight = (el: Element | null) => {
    if (highlighted.current === el) return
    highlighted.current?.classList.remove('board-reconnect-target')
    el?.classList.add('board-reconnect-target')
    highlighted.current = el
  }

  const grip = (end: End, at: Point) => {
    const other = end === 'source' ? target : source
    const stop = () => {
      highlight(null)
      setMoving(null)
    }
    return (
      <div
        key={end}
        aria-hidden
        data-testid={`board-arrow-${end === 'source' ? 'start' : 'end'}`}
        className="board-arrow-grip nodrag nopan pointer-events-auto absolute size-3 cursor-grab rounded-full border-2 border-ring bg-background shadow-sm active:cursor-grabbing pointer-coarse:size-5"
        style={{ transform: `translate(-50%, -50%) translate(${at.x}px, ${at.y}px)`, zIndex: ON_TOP }}
        onPointerDown={(e) => {
          if (e.button !== 0) return
          e.stopPropagation()
          e.currentTarget.setPointerCapture(e.pointerId)
          setMoving({ end, point: at })
        }}
        onPointerMove={(e) => {
          if (moving?.end !== end) return
          setMoving({ end, point: rf.screenToFlowPosition({ x: e.clientX, y: e.clientY }) })
          const over = itemAt(e, other)
          highlight(over ? document.querySelector(`.react-flow__node[data-id="${CSS.escape(over)}"]`) : null)
        }}
        onPointerUp={(e) => {
          if (moving?.end !== end) return
          const over = itemAt(e, other)
          stop()
          if (over && over !== (end === 'source' ? source : target)) board.reconnectEdge(id, end, over)
        }}
        onPointerCancel={stop}
      />
    )
  }

  return (
    <>
      <BaseEdge
        id={id}
        path={arrow.line}
        interactionWidth={18}
        style={{ stroke: color, strokeWidth: selected ? 2 : 1.5, strokeDasharray: moving ? '4 4' : dashOf(style.line) }}
      />
      <MarkerPath m={arrow.headMarker} color={color} />
      <MarkerPath m={arrow.tailMarker} color={color} />
      <EdgeLabelRenderer>
        {selected && !editing && [grip('source', moving?.end === 'source' ? moving.point : arrow.start), grip('target', moving?.end === 'target' ? moving.point : arrow.end)]}
        {!moving && (['source', 'target'] as const).map((end) => (
          <EndLabel
            key={end}
            edgeId={id}
            end={end}
            at={end === 'source' ? arrow.startLabel : arrow.endLabel}
            text={(end === 'source' ? data?.sourceLabel : data?.targetLabel) ?? ''}
            selected={!!selected}
          />
        ))}
        {!moving && (
          <div
            className="nodrag nopan pointer-events-auto absolute flex flex-col items-center gap-1"
            style={{
              transform: `translate(-50%, -50%) translate(${arrow.label.x}px, ${arrow.label.y}px)`,
              ...(selected || editing ? { zIndex: ON_TOP } : {}),
            }}
          >
            {editing ? (
              <input
                autoFocus
                defaultValue={label}
                aria-label="Arrow label"
                placeholder="Label"
                className="h-7 w-36 rounded-md border bg-background px-2 text-center font-page text-xs shadow-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/60 pointer-coarse:text-base"
                onBlur={(e) => board.setEdgeLabel(id, e.currentTarget.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') e.currentTarget.blur()
                  else if (e.key === 'Escape') {
                    e.currentTarget.value = label
                    e.currentTarget.blur()
                  }
                }}
              />
            ) : (
              label && (
                <span
                  data-testid="board-arrow-label"
                  onDoubleClick={() => board.setEditingId(id)}
                  className={cn(
                    'board-arrow-label max-w-48 truncate rounded-md border bg-background px-2 py-0.5 font-page text-xs text-foreground shadow-sm',
                    selected && 'border-ring',
                  )}
                >
                  {label}
                </span>
              )
            )}
            {selected && !editing && (
              <BoardToolbar label="Arrow">
                <ToolbarButton label={label ? 'Edit label' : 'Add label'} icon={Tag} onClick={() => board.setEditingId(id)} />
                <RelationMenu id={id} style={style} current={relation?.id} />
                <ToolbarButton label="Curved" icon={Spline} pressed={curved} onClick={() => board.setEdgeShape(id, curved ? 'straight' : 'curved')} />
                <ToolbarButton label="Reverse direction" icon={ArrowLeftRight} onClick={() => board.reverseEdge(id)} />
                <ToolbarButton label="Delete arrow" icon={Trash2} onClick={() => board.removeEdges([id])} />
              </BoardToolbar>
            )}
          </div>
        )}
      </EdgeLabelRenderer>
    </>
  )
}

/**
 * A small label at one end of an arrow (a UML multiplicity like "1..*", or a role name): shown when it has text,
 * edited in place (the arrow's toolbar menu starts it, or a double-click on it)
 */
function EndLabel({ edgeId, end, at, text, selected }: { edgeId: string; end: 'source' | 'target'; at: Point; text: string; selected: boolean }) {
  const board = useBoard()
  const editing = board.editingId === `${edgeId}:${end}`
  if (!editing && !text) return null
  return (
    <div
      className="nodrag nopan pointer-events-auto absolute"
      style={{ transform: `translate(-50%, -50%) translate(${at.x}px, ${at.y}px)`, ...(editing || selected ? { zIndex: ON_TOP } : {}) }}
    >
      {editing ? (
        <input
          autoFocus
          defaultValue={text}
          aria-label={end === 'source' ? 'Label at the start' : 'Label at the end'}
          placeholder="1..*"
          className="h-6 w-20 rounded-md border bg-background px-1.5 text-center font-page text-xs shadow-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/60 pointer-coarse:text-base"
          onBlur={(e) => board.setEdgeEndLabel(edgeId, end, e.currentTarget.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur()
            else if (e.key === 'Escape') {
              e.currentTarget.value = text
              e.currentTarget.blur()
            }
          }}
        />
      ) : (
        <span
          data-testid={`board-arrow-${end === 'source' ? 'start' : 'end'}-label`}
          onDoubleClick={() => board.setEditingId(`${edgeId}:${end}`)}
          className={cn('board-arrow-end-label block max-w-32 truncate rounded px-1 font-page text-[11px] leading-4 text-muted-foreground', selected && 'text-foreground')}
        >
          {text}
        </span>
      )}
    </div>
  )
}

/**
 * The arrow's style in its toolbar: a UML relation (inheritance, composition, dependency…) in one pick, or each end
 * and the line on their own, and the small labels at the ends
 */
function RelationMenu({ id, style, current }: { id: string; style: ArrowStyle; current: string | undefined }) {
  const board = useBoard()
  const endItems = (which: 'head' | 'tail') =>
    ARROW_HEADS.map((h: ArrowHead) => (
      <DropdownMenuItem key={h} onSelect={() => board.setEdgeStyle(id, { [which]: h })}>
        <RelationGlyph style={which === 'head' ? { head: h, tail: 'none', line: 'solid' } : { head: 'none', tail: h, line: 'solid' }} />
        {ARROW_HEAD_NAMES[h]}
        {style[which] === h && <Check className="ml-auto" />}
      </DropdownMenuItem>
    ))
  return (
    <DropdownMenu>
      <Tip label="Relation">
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="xs" className="gap-1 px-1.5 pointer-coarse:h-9" aria-label="Relation" data-testid="board-arrow-relation">
            <RelationGlyph style={style} />
            <ChevronDown className="size-3 opacity-60" />
          </Button>
        </DropdownMenuTrigger>
      </Tip>
      {/* Focus stays where the pick puts it (an end label's field), not back on the button */}
      <DropdownMenuContent align="start" className="w-64" onCloseAutoFocus={(e) => e.preventDefault()}>
        <DropdownMenuLabel>Relation</DropdownMenuLabel>
        {RELATIONS.map((r) => (
          <DropdownMenuItem key={r.id} onSelect={() => board.setEdgeStyle(id, r.style)} title={r.hint}>
            <RelationGlyph style={r.style} />
            {r.label}
            {current === r.id && <Check className="ml-auto" />}
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuSub>
          <DropdownMenuSubTrigger>End</DropdownMenuSubTrigger>
          <DropdownMenuSubContent>{endItems('head')}</DropdownMenuSubContent>
        </DropdownMenuSub>
        <DropdownMenuSub>
          <DropdownMenuSubTrigger>Start</DropdownMenuSubTrigger>
          <DropdownMenuSubContent>{endItems('tail')}</DropdownMenuSubContent>
        </DropdownMenuSub>
        <DropdownMenuSub>
          <DropdownMenuSubTrigger>Line</DropdownMenuSubTrigger>
          <DropdownMenuSubContent>
            {(['solid', 'dashed', 'dotted'] as LineStyle[]).map((l) => (
              <DropdownMenuItem key={l} onSelect={() => board.setEdgeStyle(id, { line: l })}>
                <RelationGlyph style={{ head: 'none', tail: 'none', line: l }} />
                {LINE_STYLE_NAMES[l]}
                {style.line === l && <Check className="ml-auto" />}
              </DropdownMenuItem>
            ))}
          </DropdownMenuSubContent>
        </DropdownMenuSub>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => board.setEditingId(`${id}:source`)}>Label at the start…</DropdownMenuItem>
        <DropdownMenuItem onSelect={() => board.setEditingId(`${id}:target`)}>Label at the end…</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
