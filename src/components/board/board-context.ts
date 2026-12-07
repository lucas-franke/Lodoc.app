import { createContext, useContext, type ReactNode } from 'react'
import type { ArrowShape, BoardColor, BoardNode, Note, NoteCardView } from '@/db/schema'
import type { ArrowStyle } from './shapes'

export interface Box {
  x: number
  y: number
  width: number
  height: number
}

/** What board items need from the canvas that hosts them. */
export interface BoardContextValue {
  /** Notes referenced on this board, by id (a missing entry means the note was deleted) */
  notes: Map<string, Note>
  /** The one item being edited in place: a text, a note card, a frame name or an arrow label ("<arrow id>:source" or
   *  ":target" for the label at one of its ends) */
  editingId: string | null
  setEditingId: (id: string | null) => void
  /** Open the note editor inside a card (zooms in first if the view is too small to type comfortably) */
  editNote: (id: string) => void
  /** The editor shown in a card while it is edited (BoardPage loads it only then; the card itself never imports it) */
  renderEditor: (note: Note) => ReactNode
  /** Removes items (notes themselves are kept), with a message that can put them back */
  removeNodes: (ids: string[]) => void
  /** Show one note card in another view */
  setCardView: (id: string, view: NoteCardView) => void
  /** A resize finished: store the new box */
  resizeEnd: (id: string, box: Box) => void
  /** Text item: grow the box to fit while typing (local only) */
  growText: (id: string, textarea: HTMLTextAreaElement) => void
  /** Text item or sticky note: save the text, ending editing (an empty text item is removed; a sticky stays) */
  commitText: (id: string, text: string) => void
  setTextSize: (id: string, size: 's' | 'm' | 'l') => void
  /** Frame: save the name (ends editing) */
  renameFrame: (id: string, title: string) => void
  /** Image: plain, or framed as a Polaroid with its caption */
  setImageStyle: (id: string, style: 'plain' | 'polaroid') => void
  /** Image: save its caption, which is also its description (ends editing; empty removes it) */
  setImageCaption: (id: string, caption: string) => void
  /** Change an item's own data as one undo step (a class's parts, …) */
  updateNode: (id: string, change: (data: BoardNode) => BoardNode) => void
  /** Grow an item to at least this height while its content needs it (local only; saved with the next change) */
  growTo: (id: string, height: number) => void
  /** Sticky note, frame, shape or class: its colour (all but a sticky note can have none) */
  setColor: (id: string, color: BoardColor | undefined) => void
  /** Open the "Connect to…" picker for an arrow starting at this item */
  connectFrom: (id: string) => void
  /** Arrow: save the label (ends editing; empty removes it) */
  setEdgeLabel: (id: string, label: string) => void
  reverseEdge: (id: string) => void
  setEdgeShape: (id: string, shape: ArrowShape) => void
  /** Arrow: its ends and line (a UML relation, or one part of it) */
  setEdgeStyle: (id: string, style: Partial<ArrowStyle>) => void
  /** Arrow: the small label at one end (ends editing; empty removes it) */
  setEdgeEndLabel: (id: string, end: 'source' | 'target', text: string) => void
  /** Attach one end of an arrow to another item (dragging its end there) */
  reconnectEdge: (id: string, end: 'source' | 'target', nodeId: string) => void
  /** Pick the item for one end of an arrow from a list (the keyboard way to reconnect) */
  pickEdgeEnd: (id: string, end: 'source' | 'target') => void
  removeEdges: (ids: string[]) => void
  /** Called when a resize starts, so outside database changes don't fight the interaction */
  beginInteraction: () => void
}

export const BoardContext = createContext<BoardContextValue | null>(null)

export function useBoard() {
  const ctx = useContext(BoardContext)
  if (!ctx) throw new Error('useBoard must be used inside the board canvas')
  return ctx
}

/** Fitting items into view: clear of the header, the board title with "Find on board" under it and the card
 *  controls, and of the zoom bar (BoardPage, ZoomSlider) */
export const FIT_PADDING = { top: '184px', bottom: '88px', x: '32px' } as const

/** Height of the page header that floats over the canvas (App.tsx, h-12) */
export const HEADER_HEIGHT = 48

/** For useStore: more than one item selected (their own toolbars make way for the selection's) */
export const severalSelected = (s: { nodes: { selected?: boolean }[] }) => {
  let count = 0
  for (const n of s.nodes) if (n.selected && ++count > 1) return true
  return false
}
