import type { XYPosition } from '@xyflow/react'
import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignHorizontalSpaceAround,
  AlignStartHorizontal,
  AlignStartVertical,
  AlignVerticalSpaceAround,
  ArrowLeftRight,
  BringToFront,
  Captions,
  ClipboardPaste,
  Copy,
  CopyPlus,
  ExternalLink,
  FileText,
  ImagePlus,
  LayoutTemplate,
  MousePointerSquareDashed,
  Palette,
  Pencil,
  Shapes,
  Waypoints,
  Redo2,
  SendToBack,
  Spline,
  SquareDashed,
  StickyNote,
  Tag,
  Trash2,
  Type,
  Undo2,
  X,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { MenuEntry } from '@/components/ItemMenu'
import { CARD_VIEW_INFO } from '@/components/note/card-views'
import { ARROW_HEADS, NOTE_CARD_VIEWS, SHAPE_KINDS, type BoardColor, type Note, type ShapeKind } from '@/db/schema'
import type { Alignment } from './arrange'
import type { BoardContextValue } from './board-context'
import { BOARD_COLORS, BOARD_COLOR_NAMES, boardFill } from './colors'
import { cardView, type BoardFlowEdge, type BoardFlowNode } from './flow'
import { ARROW_HEAD_NAMES, LINE_STYLE_NAMES, RELATIONS, SHAPES, SHAPE_GROUPS, arrowStyle, diagramLabel, relationOf } from './shapes'

/** What the board's menu is about: the canvas (at a point), one or more items, or an arrow */
export type MenuTarget = { kind: 'pane'; at: XYPosition } | { kind: 'nodes'; ids: string[] } | { kind: 'edge'; id: string }

/** What the page does for the menu, besides what items do for themselves (BoardContext) */
export interface MenuActions {
  canUndo: boolean
  canRedo: boolean
  undo: () => void
  redo: () => void
  selectAll: () => void
  paste: (at?: XYPosition) => void
  addNote: (at?: XYPosition) => void
  addText: (at?: XYPosition) => void
  addSticky: (at?: XYPosition) => void
  addImage: (at?: XYPosition) => void
  addFrame: (at?: XYPosition) => void
  /** A diagram shape, a use case or a UML class box */
  addShape: (kind: ShapeKind | 'class' | 'usecase', at?: XYPosition) => void
  copy: () => void
  duplicate: () => void
  bringToFront: (ids: string[]) => void
  sendToBack: (ids: string[]) => void
  align: (how: Alignment) => void
  distribute: (axis: 'x' | 'y') => void
  openNote: (noteId: string) => void
}

/** The colours as menu choices (with "No colour" first, for frames) */
export function colorEntries(current: BoardColor | undefined, set: (color: BoardColor | undefined) => void, none = false): MenuEntry[] {
  return [
    ...(none ? [{ type: 'item' as const, label: 'No colour', checked: !current, onSelect: () => set(undefined) }] : []),
    ...BOARD_COLORS.map((c) => ({ type: 'item' as const, label: BOARD_COLOR_NAMES[c], swatch: boardFill(c), checked: current === c, onSelect: () => set(c) })),
  ]
}

const ALIGNMENTS: { how: Alignment; label: string; icon: LucideIcon }[] = [
  { how: 'left', label: 'Left edges', icon: AlignStartVertical },
  { how: 'center', label: 'Centres', icon: AlignCenterVertical },
  { how: 'right', label: 'Right edges', icon: AlignEndVertical },
  { how: 'top', label: 'Top edges', icon: AlignStartHorizontal },
  { how: 'middle', label: 'Middles', icon: AlignCenterHorizontal },
  { how: 'bottom', label: 'Bottom edges', icon: AlignEndHorizontal },
]

/** Align and distribute, for a selection of several items */
export function arrangeEntries(count: number, a: MenuActions): MenuEntry[] {
  return [
    { type: 'sub', label: 'Align', icon: AlignStartVertical, entries: ALIGNMENTS.map(({ how, label, icon }) => ({ type: 'item' as const, label, icon, onSelect: () => a.align(how) })) },
    {
      type: 'sub',
      label: 'Distribute',
      icon: AlignHorizontalSpaceAround,
      entries: [
        { type: 'item', label: 'Horizontally', icon: AlignHorizontalSpaceAround, disabled: count < 3, onSelect: () => a.distribute('x') },
        { type: 'item', label: 'Vertically', icon: AlignVerticalSpaceAround, disabled: count < 3, onSelect: () => a.distribute('y') },
      ],
    },
  ]
}

function paneEntries(at: XYPosition, a: MenuActions): MenuEntry[] {
  return [
    { type: 'item', label: 'Paste', icon: ClipboardPaste, shortcut: 'Ctrl V', onSelect: () => a.paste(at) },
    { type: 'separator' },
    { type: 'item', label: 'Note…', icon: FileText, shortcut: 'N', onSelect: () => a.addNote(at) },
    { type: 'item', label: 'Text', icon: Type, shortcut: 'T', onSelect: () => a.addText(at) },
    { type: 'item', label: 'Sticky note', icon: StickyNote, shortcut: 'S', onSelect: () => a.addSticky(at) },
    { type: 'item', label: 'Image…', icon: ImagePlus, shortcut: 'I', onSelect: () => a.addImage(at) },
    { type: 'item', label: 'Frame', icon: SquareDashed, shortcut: 'F', onSelect: () => a.addFrame(at) },
    {
      type: 'sub',
      label: 'Shape',
      icon: Shapes,
      entries: SHAPE_GROUPS.flatMap((group, i) => [
        ...(i ? [{ type: 'separator' as const }] : []),
        ...group.kinds.map((kind) => ({
          type: 'item' as const,
          label: diagramLabel(kind),
          onSelect: () => a.addShape(kind, at),
        })),
      ]),
    },
    { type: 'separator' },
    { type: 'item', label: 'Select all', icon: MousePointerSquareDashed, shortcut: 'Ctrl A', onSelect: a.selectAll },
    { type: 'item', label: 'Undo', icon: Undo2, shortcut: 'Ctrl Z', disabled: !a.canUndo, onSelect: a.undo },
    { type: 'item', label: 'Redo', icon: Redo2, shortcut: 'Ctrl Shift Z', disabled: !a.canRedo, onSelect: a.redo },
  ]
}

/** What only this kind of item has: open a note, a text's size, a colour… */
function ownEntries(n: BoardFlowNode, notes: Map<string, Note>, board: BoardContextValue, a: MenuActions): MenuEntry[] {
  const d = n.data
  switch (d.type) {
    case 'note': {
      if (!notes.has(d.noteId)) return []
      const view = cardView(d)
      return [
        { type: 'item', label: 'Open note', icon: ExternalLink, onSelect: () => a.openNote(d.noteId) },
        { type: 'item', label: 'Edit here', icon: Pencil, onSelect: () => board.editNote(n.id) },
        {
          type: 'sub',
          label: 'Card view',
          icon: LayoutTemplate,
          entries: NOTE_CARD_VIEWS.map((v) => ({ type: 'item' as const, label: CARD_VIEW_INFO[v].label, checked: v === view, onSelect: () => board.setCardView(n.id, v) })),
        },
      ]
    }
    case 'text':
      return [
        { type: 'item', label: 'Edit text', icon: Pencil, onSelect: () => board.setEditingId(n.id) },
        {
          type: 'sub',
          label: 'Size',
          icon: Type,
          entries: (['s', 'm', 'l'] as const).map((size) => ({
            type: 'item' as const,
            label: { s: 'Small', m: 'Medium', l: 'Large' }[size],
            checked: d.size === size,
            onSelect: () => board.setTextSize(n.id, size),
          })),
        },
      ]
    case 'sticky':
      return [
        { type: 'item', label: 'Write on it', icon: Pencil, onSelect: () => board.setEditingId(n.id) },
        { type: 'sub', label: 'Colour', icon: Palette, entries: colorEntries(d.color, (c) => c && board.setColor(n.id, c)) },
      ]
    case 'image':
      return [
        { type: 'item', label: 'Plain', checked: d.style !== 'polaroid', onSelect: () => board.setImageStyle(n.id, 'plain') },
        { type: 'item', label: 'Polaroid', checked: d.style === 'polaroid', onSelect: () => board.setImageStyle(n.id, 'polaroid') },
        ...(d.style === 'polaroid' ? [{ type: 'item' as const, label: 'Caption', icon: Captions, onSelect: () => board.setEditingId(n.id) }] : []),
      ]
    case 'frame':
      return [
        { type: 'item', label: 'Rename', icon: Pencil, onSelect: () => board.setEditingId(n.id) },
        { type: 'sub', label: 'Colour', icon: Palette, entries: colorEntries(d.color, (c) => board.setColor(n.id, c), true) },
      ]
    case 'shape': {
      const dot = d.shape === 'start' || d.shape === 'end'
      return [
        ...(SHAPES[d.shape].noText ? [] : [{ type: 'item' as const, label: 'Edit text', icon: Pencil, onSelect: () => board.setEditingId(n.id) }]),
        {
          type: 'sub',
          label: 'Shape',
          icon: Shapes,
          // A shape with text becomes another shape with text (the dots have none, so they only swap with each other)
          entries: SHAPE_KINDS.filter((k) => !!SHAPES[k].noText === !!SHAPES[d.shape].noText).map((k) => ({
            type: 'item' as const,
            label: SHAPES[k].label,
            checked: k === d.shape,
            onSelect: () => board.updateNode(n.id, (x) => (x.type === 'shape' ? { ...x, shape: k } : x)),
          })),
        },
        ...(dot ? [] : [{ type: 'sub' as const, label: 'Colour', icon: Palette, entries: colorEntries(d.color, (c) => board.setColor(n.id, c), true) }]),
      ]
    }
    case 'class':
      return [
        { type: 'item', label: 'Edit class', icon: Pencil, onSelect: () => board.setEditingId(n.id) },
        { type: 'sub', label: 'Colour', icon: Palette, entries: colorEntries(d.color, (c) => board.setColor(n.id, c), true) },
      ]
  }
}

function nodeEntries(nodes: BoardFlowNode[], notes: Map<string, Note>, board: BoardContextValue, a: MenuActions): MenuEntry[] {
  const ids = nodes.map((n) => n.id)
  const one = nodes.length === 1 ? nodes[0] : null
  const onlyCards = nodes.every((n) => n.data.type === 'note')
  return [
    ...(one ? ownEntries(one, notes, board, a) : arrangeEntries(nodes.length, a)),
    ...(one
      ? [{ type: 'item' as const, label: 'Connect to…', icon: Spline, onSelect: () => board.connectFrom(one.id) }]
      : [{ type: 'item' as const, label: 'Frame around them', icon: SquareDashed, onSelect: () => a.addFrame() }]),
    { type: 'separator' },
    { type: 'item', label: 'Copy', icon: Copy, shortcut: 'Ctrl C', onSelect: a.copy },
    ...(onlyCards ? [] : [{ type: 'item' as const, label: 'Duplicate', icon: CopyPlus, shortcut: 'Ctrl D', onSelect: a.duplicate }]),
    { type: 'separator' },
    { type: 'item', label: 'Bring to front', icon: BringToFront, onSelect: () => a.bringToFront(ids) },
    { type: 'item', label: 'Send to back', icon: SendToBack, onSelect: () => a.sendToBack(ids) },
    { type: 'separator' },
    {
      type: 'item',
      label: one ? (one.data.type === 'note' ? 'Remove from board' : one.data.type === 'frame' ? 'Remove frame' : 'Delete') : `Remove ${nodes.length} items`,
      icon: one?.data.type === 'note' || one?.data.type === 'frame' ? X : Trash2,
      shortcut: 'Delete',
      destructive: true,
      onSelect: () => board.removeNodes(ids),
    },
  ]
}

function edgeEntries(edge: BoardFlowEdge, board: BoardContextValue): MenuEntry[] {
  const curved = edge.data?.shape === 'curved'
  const style = arrowStyle(edge.data)
  const current = relationOf(style)?.id
  const ends = (which: 'head' | 'tail'): MenuEntry[] =>
    ARROW_HEADS.map((h) => ({ type: 'item' as const, label: ARROW_HEAD_NAMES[h], checked: style[which] === h, onSelect: () => board.setEdgeStyle(edge.id, { [which]: h }) }))
  return [
    { type: 'item', label: edge.data?.label ? 'Edit label' : 'Add label', icon: Tag, onSelect: () => board.setEditingId(edge.id) },
    {
      type: 'sub',
      label: 'Relation',
      icon: Waypoints,
      entries: [
        ...RELATIONS.map((r) => ({ type: 'item' as const, label: r.label, checked: r.id === current, onSelect: () => board.setEdgeStyle(edge.id, r.style) })),
        { type: 'separator' as const },
        { type: 'sub' as const, label: 'End', entries: ends('head') },
        { type: 'sub' as const, label: 'Start', entries: ends('tail') },
        {
          type: 'sub' as const,
          label: 'Line',
          entries: (['solid', 'dashed', 'dotted'] as const).map((l) => ({ type: 'item' as const, label: LINE_STYLE_NAMES[l], checked: style.line === l, onSelect: () => board.setEdgeStyle(edge.id, { line: l }) })),
        },
      ],
    },
    { type: 'item', label: 'Label at the start…', onSelect: () => board.setEditingId(`${edge.id}:source`) },
    { type: 'item', label: 'Label at the end…', onSelect: () => board.setEditingId(`${edge.id}:target`) },
    { type: 'item', label: 'Curved', checked: curved, onSelect: () => board.setEdgeShape(edge.id, curved ? 'straight' : 'curved') },
    { type: 'item', label: 'Reverse direction', icon: ArrowLeftRight, onSelect: () => board.reverseEdge(edge.id) },
    { type: 'item', label: 'Change start…', onSelect: () => board.pickEdgeEnd(edge.id, 'source') },
    { type: 'item', label: 'Change end…', onSelect: () => board.pickEdgeEnd(edge.id, 'target') },
    { type: 'separator' },
    { type: 'item', label: 'Delete arrow', icon: Trash2, shortcut: 'Delete', destructive: true, onSelect: () => board.removeEdges([edge.id]) },
  ]
}

/** The entries of the board's menu for what was right-clicked (long-pressed, or chosen with Shift+F10) */
export function menuEntries(
  target: MenuTarget,
  { nodes, edges, notes, board, actions }: { nodes: BoardFlowNode[]; edges: BoardFlowEdge[]; notes: Map<string, Note>; board: BoardContextValue; actions: MenuActions },
): MenuEntry[] {
  if (target.kind === 'pane') return paneEntries(target.at, actions)
  if (target.kind === 'edge') {
    const edge = edges.find((e) => e.id === target.id)
    return edge ? edgeEntries(edge, board) : []
  }
  const ids = new Set(target.ids)
  const chosen = nodes.filter((n) => ids.has(n.id))
  return chosen.length ? nodeEntries(chosen, notes, board, actions) : []
}

/** What screen readers call the menu */
export function menuLabel(target: MenuTarget, count: number) {
  if (target.kind === 'pane') return 'Board'
  if (target.kind === 'edge') return 'Arrow'
  return count > 1 ? `${count} items` : 'Item'
}
