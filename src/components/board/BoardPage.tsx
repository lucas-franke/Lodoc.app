import '@xyflow/react/dist/style.css'
import { useDroppable } from '@dnd-kit/core'
import {
  Background,
  MiniMap,
  Panel,
  ReactFlow,
  ReactFlowProvider,
  applyEdgeChanges,
  useNodesInitialized,
  useReactFlow,
  useStore,
  type Connection,
  type EdgeChange,
  type XYPosition,
} from '@xyflow/react'
import { useLiveQuery } from 'dexie-react-hooks'
import { nanoid } from 'nanoid'
import { useTheme } from 'next-themes'
import { LayoutGrid } from 'lucide-react'
import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type MouseEvent as ReactMouseEvent } from 'react'
import { useBottomUi } from '@/hooks/useBottomUi'
import { openNote } from '@/hooks/useRoute'
import { useWideScreen } from '@/hooks/useWideScreen'
import { PointMenu } from '@/components/ItemMenu'
import { Tip } from '@/components/Tip'
import { Button } from '@/components/ui/button'
import { useAppEvent } from '@/lib/app-events'
import { playOnce, reducedMotion, motionMs } from '@/lib/joy'
import { isTouchScreen, isTyping } from '@/lib/keyboard'
import { notify } from '@/lib/notify'
import { useRegisterCanvasDrop } from '@/components/dnd/dnd-registry'
import type { DndData } from '@/components/sidebar/tree-dnd'
import { isImageFile } from '@/db/assets'
import { putBackBoardItems, updateBoard } from '@/db/boards'
import { db } from '@/db/db'
import type { ArrowShape, Board, BoardColor, BoardNode, Note, NoteCardView, ShapeKind } from '@/db/schema'
import { cn } from '@/lib/utils'
import { align as alignItems, bringToFront, carryAlong, distribute as distributeItems, sendToBack, topLevel, type Alignment, type Item, type Moves } from './arrange'
import { ArrowEdge } from './ArrowEdge'
import { BoardContext, FIT_PADDING, HEADER_HEIGHT, type BoardContextValue, type Box } from './board-context'
import { menuEntries, menuLabel, type MenuActions, type MenuTarget } from './board-menu-entries'
import { BoardEmptyHint } from './BoardEmptyHint'
import { BoardTitle } from './BoardTitle'
import { CardViewMenu } from './CardViewMenu'
import { ConnectPicker } from './ConnectPicker'
import { NodeSearch } from './NodeSearch'
import { NotePicker } from './NotePicker'
import { SelectionToolbar } from './SelectionToolbar'
import { SnapGuides } from './SnapGuides'
import { ToolDock } from './ToolDock'
import { bounds, center } from './geometry'
import { rememberStickyColor, useAddItems } from './use-add-items'
import { useBoardClipboard } from './use-board-clipboard'
import { openBoard, useBoardDocument } from './use-board-document'
import { useBoardDrag } from './use-board-drag'
import { useBoardShortcuts, type Tool } from './use-board-shortcuts'
import { useLongPress } from './use-long-press'
import { useMinimapSetting } from './use-minimap'
import { useTidy } from './use-tidy'
import { ZoomSlider } from './ZoomSlider'
import { itemLabel, nodeRect, toBoardEdge, toBoardNode, toFlowEdge, withCardView, type BoardFlowEdge, type BoardFlowNode } from './flow'
import { FrameNode } from './nodes/FrameNode'
import { ImageNode } from './nodes/ImageNode'
import { NoteNode } from './nodes/NoteNode'
import { StickyNode } from './nodes/StickyNode'
import { TextNode } from './nodes/TextNode'
import { ShapeNode } from './nodes/ShapeNode'
import { ClassNode } from './nodes/ClassNode'
import { CLASS_INFO, SHAPES, type ArrowStyle } from './shapes'

// The editor is the heaviest part of the app; it is only loaded once a card is edited (or a note is opened)
const NoteEditor = lazy(() => import('@/components/editor/NoteEditor').then((m) => ({ default: m.NoteEditor })))
/** A note card's editor while it is edited */
const renderEditor = (note: Note) => (
  <Suspense fallback={null}>
    <NoteEditor key={note.id} note={note} embedded />
  </Suspense>
)

const nodeTypes = { note: NoteNode, text: TextNode, sticky: StickyNode, image: ImageNode, frame: FrameNode, shape: ShapeNode, class: ClassNode }
const edgeTypes = { arrow: ArrowEdge }
const NO_NOTES = new Map<string, Note>()
const KIND_NAMES: Record<BoardNode['type'], string> = { note: 'Note', text: 'Text', sticky: 'Sticky note', image: 'Image', frame: 'Frame', shape: 'Shape', class: CLASS_INFO.label }
/** What screen readers call an item: a shape by its kind ("Decision: Paid?") */
const kindName = (d: BoardNode) => (d.type === 'shape' ? SHAPES[d.shape].label : KIND_NAMES[d.type])

/** The board canvas. Loaded lazily, so React Flow is its own chunk. */
export default function BoardPage({ board }: { board: Board }) {
  return (
    <ReactFlowProvider>
      <Canvas board={board} />
    </ReactFlowProvider>
  )
}

/** The arrow tool: waiting for the item an arrow starts at (from: null), then for the one it points to */
type ArrowMode = { from: string | null } | null

function Canvas({ board }: { board: Board }) {
  const { resolvedTheme } = useTheme()
  // Notifications keep clear of the tools and the zoom bar
  useBottomUi('board')
  const wide = useWideScreen()
  const doc = useBoardDocument(board)
  const { nodes, edges, setNodes, setEdges, nodesRef, edgesRef, editingId, setEditingId, commit, interacting } = doc

  const rf = useReactFlow()
  const container = useRef<HTMLDivElement | null>(null)
  // The canvas is a drop target for notes dragged from the sidebar (see AppDnd)
  const { setNodeRef: setDropRef, isOver, active: dragged } = useDroppable({
    id: 'canvas',
    data: { type: 'canvas' } satisfies DndData,
  })
  const noteOver = isOver && dragged?.data.current?.type === 'note'
  const [filesOver, setFilesOver] = useState(false)

  /** An item's box as drawn: a text item grows past its set height with its text */
  const drawnRect = useCallback(
    (n: BoardFlowNode) => {
      const measured = rf.getInternalNode(n.id)?.measured
      const r = nodeRect(n)
      return { ...r, width: measured?.width ?? r.width, height: measured?.height ?? r.height }
    },
    [rf],
  )

  // A saved view can show nothing on another screen (a board arranged on a wide desktop, opened on a phone):
  // when no item is in view on opening, everything is fitted in once
  const nodesInitialized = useNodesInitialized()
  const viewChecked = useRef(false)
  useEffect(() => {
    if (viewChecked.current || !nodesInitialized || !container.current) return
    viewChecked.current = true
    if (!nodesRef.current.length) return
    const r = container.current.getBoundingClientRect()
    const from = rf.screenToFlowPosition({ x: r.left, y: r.top + HEADER_HEIGHT })
    const to = rf.screenToFlowPosition({ x: r.right, y: r.bottom })
    const inView = nodesRef.current.some((n) => {
      // In view = its middle is on screen (a card peeking in at the edge doesn't count)
      const c = center(drawnRect(n))
      return c.x > from.x && c.x < to.x && c.y > from.y && c.y < to.y
    })
    if (!inView) void rf.fitView({ padding: FIT_PADDING, maxZoom: 1 })
  }, [nodesInitialized, rf, nodesRef, drawnRect])

  // ---- sparks of joy: items settle where they land, new arrows draw themselves in ---------

  /** A soft spring on items that were just dropped or added */
  const settle = useCallback((ids: string[]) => {
    requestAnimationFrame(() => {
      for (const id of ids) {
        const el = container.current?.querySelector(`.react-flow__node[data-id="${CSS.escape(id)}"] > *`)
        if (el) playOnce(el, 'joy-settle')
      }
    })
  }, [])

  /** A new arrow's line draws from its start to its end, then the head appears */
  const drawIn = useCallback((edgeId: string) => {
    if (reducedMotion()) return
    // Two frames: the arrow is rendered and measured by then
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        const edge = container.current?.querySelector(`.react-flow__edge[data-id="${CSS.escape(edgeId)}"]`)
        const line = edge?.querySelector<SVGPathElement>('.react-flow__edge-path')
        if (!edge || !line) return
        const length = line.getTotalLength()
        const timing = { duration: 380, easing: 'cubic-bezier(0.3, 0.7, 0.4, 1)' }
        const dash = `${length}`
        line.animate([{ strokeDasharray: dash, strokeDashoffset: length }, { strokeDasharray: dash, strokeDashoffset: 0 }], timing)
        edge.querySelector('path:not(.react-flow__edge-path):not(.react-flow__edge-interaction)')?.animate([{ opacity: 0 }, { opacity: 0, offset: 0.7 }, { opacity: 1 }], timing)
      }),
    )
  }, [])

  const noteView = board.noteView ?? 'full'
  const add = useAddItems(doc, container, { noteView, settle })
  const { onNodesChange, startDrag, stopDrag, guides, dropFrameId } = useBoardDrag(doc, container, settle)
  const { tidyUp, finishTidy } = useTidy(doc)

  // Referenced notes: one query for the whole board, so a rename or edit anywhere updates every card
  const idsKey = useMemo(
    () => [...new Set(nodes.flatMap((n) => (n.data.type === 'note' ? [n.data.noteId] : [])))].sort().join(','),
    [nodes],
  )
  const notes = useLiveQuery(
    async () => {
      const found = await db.notes.bulkGet(idsKey ? idsKey.split(',') : [])
      return new Map(found.flatMap((n) => (n ? [[n.id, n] as const] : [])))
    },
    [idsKey],
    NO_NOTES,
  )
  const noteIdsOnBoard = useMemo(() => new Set(idsKey ? idsKey.split(',') : []), [idsKey])

  // ---- removing, with a way back ---------------------------------------------------------

  /**
   * Removes items and arrows in one step. Removing items says so, with Undo: that puts them back wherever the board
   * is by then (even after leaving it). Arrows alone go quietly; Ctrl+Z brings them back.
   */
  const removeItems = useCallback(
    (nodeIds: string[], edgeIds: string[], verb = 'Removed') => {
      const gone = new Set(nodeIds)
      const goneEdges = new Set(edgeIds)
      const removed = nodesRef.current.filter((n) => gone.has(n.id))
      const kept = nodesRef.current.filter((n) => !gone.has(n.id))
      const keptIds = new Set(kept.map((n) => n.id))
      const removedEdges = edgesRef.current.filter((e) => goneEdges.has(e.id) || !keptIds.has(e.source) || !keptIds.has(e.target))
      commit(kept, { edges: edgesRef.current.filter((e) => !goneEdges.has(e.id)) })
      if (!removed.length) return
      const items = { nodes: removed.map(toBoardNode), edges: removedEdges.map(toBoardEdge) }
      const what = removed.length === 1 ? `“${itemLabel(removed[0].data, notes)}”` : `${removed.length} items`
      const boardId = board.id
      notify(verb === 'Removed' ? `Removed ${what} from the board` : `${verb} ${what}`, {
        action: {
          label: 'Undo',
          onClick: () => {
            const open = openBoard(boardId)
            if (open) open(items)
            else void putBackBoardItems(boardId, items.nodes, items.edges)
          },
        },
      })
    },
    [commit, nodesRef, edgesRef, notes, board.id],
  )
  const removeNodes = useCallback((ids: string[]) => removeItems(ids, []), [removeItems])

  const clipboard = useBoardClipboard(doc, add, { container, notes, settle, removeItems })

  // ---- changing items --------------------------------------------------------------------

  const patch = useCallback(
    (id: string, change: (data: BoardNode) => BoardNode, merge?: string) =>
      commit(nodesRef.current.map((n) => (n.id === id ? { ...n, data: change(n.data) } : n)), { merge }),
    [commit, nodesRef],
  )

  const resizeEnd = useCallback(
    (id: string, box: Box) =>
      commit(nodesRef.current.map((n) => (n.id === id ? { ...n, position: { x: box.x, y: box.y }, width: box.width, height: box.height } : n))),
    [commit, nodesRef],
  )

  const setCardView = useCallback(
    (id: string, view: NoteCardView) => commit(nodesRef.current.map((n) => (n.id === id ? withCardView(n, view) : n))),
    [commit, nodesRef],
  )

  /** The toolbar: every note card switches, and new cards start in this view */
  const setAllCardViews = useCallback(
    (view: NoteCardView) => commit(nodesRef.current.map((n) => withCardView(n, view)), { noteView: view }),
    [commit, nodesRef],
  )

  const growText = useCallback(
    (id: string, textarea: HTMLTextAreaElement) => {
      // Measure what the text needs (auto height), and only ever grow the box while typing
      textarea.style.height = 'auto'
      const needed = Math.ceil(textarea.scrollHeight) + 16
      textarea.style.height = ''
      setNodes((ns) => ns.map((n) => (n.id === id && (n.height ?? 0) < needed ? { ...n, height: needed } : n)))
    },
    [setNodes],
  )

  const commitText = useCallback(
    (id: string, text: string) => {
      setEditingId(null)
      const node = nodesRef.current.find((n) => n.id === id)
      // An empty text item is removed; an empty sticky note stays (the paper itself is something)
      if (node?.data.type === 'text' && text.trim() === '') commit(nodesRef.current.filter((n) => n.id !== id))
      else patch(id, (d) => ({ ...d, text }) as BoardNode)
    },
    [commit, patch, nodesRef, setEditingId],
  )

  const setTextSize = useCallback((id: string, size: 's' | 'm' | 'l') => patch(id, (d) => ({ ...d, size }) as BoardNode), [patch])

  const renameFrame = useCallback(
    (id: string, title: string) => {
      setEditingId(null)
      patch(id, (d) => (d.type === 'frame' ? { ...d, title: title.trim() } : d))
    },
    [patch, setEditingId],
  )

  const setImageStyle = useCallback(
    (id: string, style: 'plain' | 'polaroid') => patch(id, (d) => (d.type === 'image' ? { ...d, style } : d)),
    [patch],
  )

  const setImageCaption = useCallback(
    (id: string, caption: string) => {
      setEditingId(null)
      const alt = caption.trim()
      patch(id, (d) => {
        if (d.type !== 'image') return d
        const data = { ...d }
        if (alt) data.alt = alt
        else delete data.alt
        return data
      })
    },
    [patch, setEditingId],
  )

  const updateNode = useCallback((id: string, change: (data: BoardNode) => BoardNode) => patch(id, change), [patch])

  /** Only ever grows, and only on screen: the next saved change stores the height */
  const growTo = useCallback(
    (id: string, height: number) => setNodes((ns) => ns.map((n) => (n.id === id && (n.height ?? n.data.height) < height ? { ...n, height } : n))),
    [setNodes],
  )

  /** Quick clicks through the colours are one undo step */
  const setColor = useCallback(
    (id: string, color: BoardColor | undefined) => {
      patch(
        id,
        (d) => {
          if (d.type === 'sticky') return color ? { ...d, color } : d
          if (d.type !== 'frame' && d.type !== 'shape' && d.type !== 'class') return d
          const data = { ...d }
          if (color) data.color = color
          else delete data.color
          return data
        },
        `color:${id}`,
      )
      if (color && nodesRef.current.find((n) => n.id === id)?.data.type === 'sticky') rememberStickyColor(color)
    },
    [patch, nodesRef],
  )

  // ---- arrows ----------------------------------------------------------------------------

  const commitEdges = useCallback((next: BoardFlowEdge[]) => commit(nodesRef.current, { edges: next }), [commit, nodesRef])

  /** A new arrow (selected), unless the same one exists already */
  const connect = useCallback(
    (source: string, target: string) => {
      if (source === target) return
      if (edgesRef.current.some((e) => e.source === source && e.target === target)) return
      const id = nanoid()
      commitEdges([...edgesRef.current.map((e) => (e.selected ? { ...e, selected: false } : e)), { ...toFlowEdge({ id, source, target }), selected: true }])
      // Only the new arrow stays selected: the toolbar of an item it joins would cover the arrow's own on a short arrow
      setNodes((ns) => ns.map((n) => (n.selected ? { ...n, selected: false } : n)))
      drawIn(id)
    },
    [commitEdges, drawIn, edgesRef, setNodes],
  )

  const setEdgeLabel = useCallback(
    (id: string, label: string) => {
      setEditingId(null)
      commitEdges(edgesRef.current.map((e) => (e.id === id ? { ...e, data: { ...e.data, label: label.trim() || undefined } } : e)))
    },
    [commitEdges, edgesRef, setEditingId],
  )

  const reverseEdge = useCallback(
    (id: string) => commitEdges(edgesRef.current.map((e) => (e.id === id ? { ...e, source: e.target, target: e.source } : e))),
    [commitEdges, edgesRef],
  )

  const setEdgeShape = useCallback(
    (id: string, shape: ArrowShape) => commitEdges(edgesRef.current.map((e) => (e.id === id ? { ...e, data: { ...e.data, shape } } : e))),
    [commitEdges, edgesRef],
  )

  const setEdgeStyle = useCallback(
    (id: string, style: Partial<ArrowStyle>) => commitEdges(edgesRef.current.map((e) => (e.id === id ? { ...e, data: { ...e.data, ...style } } : e))),
    [commitEdges, edgesRef],
  )

  const setEdgeEndLabel = useCallback(
    (id: string, end: 'source' | 'target', text: string) => {
      setEditingId(null)
      const key = end === 'source' ? 'sourceLabel' : 'targetLabel'
      commitEdges(edgesRef.current.map((e) => (e.id === id ? { ...e, data: { ...e.data, [key]: text.trim() || undefined } } : e)))
    },
    [commitEdges, edgesRef, setEditingId],
  )

  /** One end of an arrow on another item; not onto the item at its other end, nor where the same arrow exists */
  const reconnectEdge = useCallback(
    (id: string, end: 'source' | 'target', nodeId: string) => {
      const edge = edgesRef.current.find((e) => e.id === id)
      if (!edge) return
      const source = end === 'source' ? nodeId : edge.source
      const target = end === 'target' ? nodeId : edge.target
      if (source === target) return
      if (edgesRef.current.some((e) => e.id !== id && e.source === source && e.target === target)) {
        notify('These two items are already connected by an arrow that way.')
        return
      }
      commitEdges(edgesRef.current.map((e) => (e.id === id ? { ...e, source, target, selected: true } : e)))
    },
    [commitEdges, edgesRef],
  )

  const removeEdges = useCallback((ids: string[]) => commitEdges(edgesRef.current.filter((e) => !ids.includes(e.id))), [commitEdges, edgesRef])

  // "Connect to…": the item the picker draws an arrow from; "Change start/end…": the arrow end the picker moves
  const [connectingFrom, setConnectingFrom] = useState<string | null>(null)
  const [edgeEnd, setEdgeEnd] = useState<{ id: string; end: 'source' | 'target' } | null>(null)
  const [arrowMode, setArrowMode] = useState<ArrowMode>(null)

  // ---- arranging -------------------------------------------------------------------------

  /** Moves the selected items (frames take what lies on them along), as one step */
  const arrangeSelection = useCallback(
    (layout: (items: Item[]) => Moves) => {
      const all = nodesRef.current
      const items = all.map((n): Item => ({ id: n.id, frame: n.data.type === 'frame', ...drawnRect(n) }))
      const selected = new Set(all.filter((n) => n.selected).map((n) => n.id))
      const moves = carryAlong(items, layout(topLevel(items.filter((i) => selected.has(i.id)))))
      commit(
        all.map((n) => {
          const to = moves.get(n.id)
          return to && (to.x !== n.position.x || to.y !== n.position.y) ? { ...n, position: to } : n
        }),
      )
    },
    [commit, nodesRef, drawnRect],
  )

  const selectOnly = useCallback(
    (ids: string[]) => {
      const chosen = new Set(ids)
      setNodes((ns) => ns.map((n) => (!!n.selected === chosen.has(n.id) ? n : { ...n, selected: chosen.has(n.id) })))
      setEdges((es) => es.map((e) => (e.selected ? { ...e, selected: false } : e)))
    },
    [setNodes, setEdges],
  )

  const selectAll = useCallback(() => selectOnly(nodesRef.current.map((n) => n.id)), [selectOnly, nodesRef])

  // ---- adding with the tools, the menu and the keys --------------------------------------

  const [notePicker, setNotePicker] = useState<{ at?: XYPosition } | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const imageAt = useRef<XYPosition | undefined>(undefined)
  // The Shapes menu in the tool dock (also opened with D), and where a shape picked from it goes
  const [shapeMenu, setShapeMenu] = useState(false)
  const shapeAt = useRef<XYPosition | undefined>(undefined)
  /** A shape, a use case or a class box from the Shapes menus */
  const addDiagramItem = useCallback(
    (kind: ShapeKind | 'class' | 'usecase', at?: XYPosition) => {
      setArrowMode(null)
      if (kind === 'class') add.addClass(at)
      else add.addShape(kind, at)
    },
    [add],
  )

  const applyTool = useCallback(
    (tool: Tool, at?: XYPosition) => {
      if (tool !== 'arrow') setArrowMode(null)
      switch (tool) {
        case 'note':
          return setNotePicker({ at })
        case 'text':
          return add.addText(at)
        case 'sticky':
          return add.addSticky(at)
        case 'image':
          imageAt.current = at
          return fileInput.current?.click()
        case 'frame':
          return add.addFrame(at)
        case 'shape':
          shapeAt.current = at
          return setShapeMenu(true)
        case 'arrow': {
          if (arrowMode) return setArrowMode(null)
          // From the one selected item: pick where it points from a list (also the keyboard way)
          const selected = nodesRef.current.filter((n) => n.selected)
          if (selected.length === 1) return setConnectingFrom(selected[0].id)
          return setArrowMode({ from: null })
        }
      }
    },
    [add, arrowMode, nodesRef],
  )

  // ---- the board's menu: right-click, long press, Shift+F10 ----------------------------------

  const [menu, setMenu] = useState<{ target: MenuTarget; x: number; y: number } | null>(null)

  /** Not in a text field or a card's editor: there the browser's own menu (spelling, paste) stays */
  const menuAllowed = (e: ReactMouseEvent) => !isTyping(e.target) && !(e.target as Element).closest?.('.bn-editor, input, textarea')

  const ignoreNativeMenu = useLongPress(container, (x, y, el) => {
    if (el.closest('.react-flow__panel, .react-flow__node-toolbar, input, textarea, [contenteditable="true"], button, a')) return
    const nodeEl = el.closest<HTMLElement>('.react-flow__node[data-id]')
    const edgeEl = el.closest<HTMLElement>('.react-flow__edge[data-id]')
    if (nodeEl?.dataset.id) {
      const id = nodeEl.dataset.id
      const node = nodesRef.current.find((n) => n.id === id)
      const ids = node?.selected ? nodesRef.current.filter((n) => n.selected).map((n) => n.id) : [id]
      if (!node?.selected) selectOnly([id])
      setMenu({ target: { kind: 'nodes', ids }, x, y })
    } else if (edgeEl?.dataset.id) {
      const id = edgeEl.dataset.id
      setEdges((es) => es.map((e) => ({ ...e, selected: e.id === id })))
      setMenu({ target: { kind: 'edge', id }, x, y })
    } else if (el.closest('.react-flow__nodesselection-rect')) {
      setMenu({ target: { kind: 'nodes', ids: nodesRef.current.filter((n) => n.selected).map((n) => n.id) }, x, y })
    } else if (el.closest('.react-flow__pane')) {
      setMenu({ target: { kind: 'pane', at: rf.screenToFlowPosition({ x, y }) }, x, y })
    }
  })

  const openMenu = (e: ReactMouseEvent, target: MenuTarget) => {
    e.preventDefault()
    // A long press opened it already (phones send their own menu event as well)
    if (!ignoreNativeMenu()) setMenu({ target, x: e.clientX, y: e.clientY })
  }

  /** Shift+F10 or the menu key: the menu of what is selected, at its middle (or of the board, in the middle) */
  const openMenuFromKeyboard = () => {
    const selected = nodesRef.current.filter((n) => n.selected)
    const edge = edgesRef.current.find((e) => e.selected)
    if (selected.length) {
      const p = rf.flowToScreenPosition(center(bounds(selected.map(drawnRect))))
      setMenu({ target: { kind: 'nodes', ids: selected.map((n) => n.id) }, ...p })
    } else if (edge) {
      const a = nodesRef.current.find((n) => n.id === edge.source)
      const b = nodesRef.current.find((n) => n.id === edge.target)
      if (!a || !b) return
      const ca = center(drawnRect(a))
      const cb = center(drawnRect(b))
      setMenu({ target: { kind: 'edge', id: edge.id }, ...rf.flowToScreenPosition({ x: (ca.x + cb.x) / 2, y: (ca.y + cb.y) / 2 }) })
    } else {
      const at = add.viewportCenter()
      setMenu({ target: { kind: 'pane', at }, ...rf.flowToScreenPosition(at) })
    }
  }

  const actions: MenuActions = {
    canUndo: doc.canUndo,
    canRedo: doc.canRedo,
    undo: doc.undo,
    redo: doc.redo,
    selectAll,
    paste: (at) => void clipboard.pasteHere(at),
    addNote: (at) => applyTool('note', at),
    addText: (at) => applyTool('text', at),
    addSticky: (at) => applyTool('sticky', at),
    addImage: (at) => applyTool('image', at),
    addFrame: (at) => applyTool('frame', at),
    addShape: addDiagramItem,
    copy: () => void clipboard.copySelection(),
    duplicate: clipboard.duplicate,
    bringToFront: (ids) => commit(bringToFront(nodesRef.current, new Set(ids))),
    sendToBack: (ids) => commit(sendToBack(nodesRef.current, new Set(ids))),
    align: (how: Alignment) => arrangeSelection((items) => alignItems(items, how)),
    distribute: (axis) => arrangeSelection((items) => distributeItems(items, axis)),
    openNote,
  }

  useBoardShortcuts(container, {
    undo: () => {
      finishTidy()
      doc.undo()
    },
    redo: () => {
      finishTidy()
      doc.redo()
    },
    selectAll,
    duplicate: clipboard.duplicate,
    escape: () => {
      if (arrowMode) {
        setArrowMode(null)
        return true
      }
      if (!nodesRef.current.some((n) => n.selected) && !edgesRef.current.some((e) => e.selected)) return false
      selectOnly([])
      return true
    },
    openMenu: openMenuFromKeyboard,
    tool: (tool) => applyTool(tool),
  })

  useAppEvent('tidy-board', tidyUp)

  useRegisterCanvasDrop(({ noteId, x, y }) => add.addNote(noteId, rf.screenToFlowPosition({ x, y })))

  // Only one editor is live at a time; opening one from a very zoomed-out view zooms in so it is readable
  const editNote = useCallback(
    (id: string) => {
      let node = nodesRef.current.find((n) => n.id === id)
      // The editor needs room: a collapsed card opens up first
      if (node?.data.type === 'note' && node.data.view === 'title') {
        node = withCardView(node, 'full')
        commit(nodesRef.current.map((n) => (n.id === id ? node! : n)))
      }
      setEditingId(id)
      if (node && rf.getZoom() < 0.75) {
        void rf.setCenter(node.position.x + (node.width ?? 300) / 2, node.position.y + (node.height ?? 200) / 2, {
          zoom: 1,
          duration: motionMs(200),
        })
      }
    },
    [rf, commit, nodesRef, setEditingId],
  )

  const context = useMemo<BoardContextValue>(
    () => ({
      notes,
      editingId,
      setEditingId,
      editNote,
      renderEditor,
      removeNodes,
      setCardView,
      resizeEnd,
      growText,
      commitText,
      setTextSize,
      renameFrame,
      setImageStyle,
      setImageCaption,
      setColor,
      updateNode,
      growTo,
      connectFrom: setConnectingFrom,
      setEdgeLabel,
      reverseEdge,
      setEdgeShape,
      setEdgeStyle,
      setEdgeEndLabel,
      reconnectEdge,
      pickEdgeEnd: (id, end) => setEdgeEnd({ id, end }),
      removeEdges,
      beginInteraction: () => doc.setInteracting(true),
    }),
    [notes, editingId, setEditingId, editNote, removeNodes, setCardView, resizeEnd, growText, commitText, setTextSize, renameFrame, setImageStyle, setImageCaption, setColor, updateNode, growTo, setEdgeLabel, reverseEdge, setEdgeShape, setEdgeStyle, setEdgeEndLabel, reconnectEdge, removeEdges, doc],
  )

  const [minimap, setMinimap] = useMinimapSetting()

  // Arrows are named after what they connect, for screen readers
  const labelledEdges = useMemo(() => {
    const byId = new Map(nodes.map((n) => [n.id, n]))
    const name = (id: string) => {
      const n = byId.get(id)
      return n ? itemLabel(n.data, notes) : ''
    }
    return edges.map((e) => ({ ...e, ariaLabel: `Arrow from ${name(e.source)} to ${name(e.target)}${e.data?.label ? ` (${e.data.label})` : ''}` }))
  }, [edges, nodes, notes])

  // Touch screens: an item moves only once it is selected (tap it, then drag), so a swipe that starts on a card
  // pans the board instead of moving the card. React Flow pans wherever an item can't be dragged.
  // Every item is named for screen readers; a frame something is being dragged into is lit up.
  const touch = isTouchScreen()
  const flowNodes = useMemo(
    () =>
      nodes.map((n) => ({
        ...n,
        ariaLabel: `${kindName(n.data)}: ${itemLabel(n.data, notes)}`,
        ...(touch && !n.selected ? { draggable: false } : {}),
        ...(n.id === dropFrameId ? { className: 'frame-drop-target' } : {}),
      })),
    [nodes, notes, touch, dropFrameId],
  )

  const menuNodes = menu?.target.kind === 'nodes' ? menu.target.ids : []
  const connectFromNode = nodes.find((n) => n.id === connectingFrom)
  const endEdge = edgeEnd ? edges.find((e) => e.id === edgeEnd.id) : undefined

  return (
    <BoardContext.Provider value={context}>
      <div
        ref={(el) => {
          container.current = el
          setDropRef(el)
        }}
        data-testid="board-page"
        data-board-id={board.id}
        data-arrow-mode={arrowMode ? '' : undefined}
        className={cn('board-canvas relative h-full w-full', (filesOver || noteOver) && 'ring-2 ring-ring/60 ring-inset')}
        // Images dragged in from the desktop (notes dragged from the sidebar are handled separately)
        onDragOver={(e) => {
          if (e.dataTransfer.types.includes('Files')) {
            e.preventDefault()
            setFilesOver(true)
          }
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setFilesOver(false)
        }}
        onDrop={(e) => {
          setFilesOver(false)
          const files = [...e.dataTransfer.files].filter(isImageFile)
          if (!files.length) return
          e.preventDefault()
          void add.addImages(files, rf.screenToFlowPosition({ x: e.clientX, y: e.clientY }))
        }}
      >
        <ReactFlow
          nodes={flowNodes}
          edges={labelledEdges}
          nodeTypes={nodeTypes}
          edgeTypes={edgeTypes}
          onNodesChange={onNodesChange}
          onEdgesChange={(changes: EdgeChange<BoardFlowEdge>[]) => setEdges((es) => applyEdgeChanges(changes, es))}
          onNodeDragStart={(_, __, draggedNodes) => startDrag(draggedNodes)}
          onNodeDragStop={stopDrag}
          onSelectionDragStart={(_, draggedNodes) => startDrag(draggedNodes)}
          onSelectionDragStop={stopDrag}
          onConnect={(c: Connection) => connect(c.source, c.target)}
          isValidConnection={(c) => c.source !== c.target}
          // Delete / Backspace: removed here, in one step with a way back (React Flow's own removal is skipped)
          onBeforeDelete={async ({ nodes: gone, edges: goneEdges }) => {
            removeItems(
              gone.map((n) => n.id),
              goneEdges.map((e) => e.id),
            )
            return false
          }}
          onEdgeDoubleClick={(_, edge) => setEditingId(edge.id)}
          // Clicking anywhere else ends in-place editing (a click inside the edited card does not)
          onPaneClick={() => {
            setEditingId(null)
            setArrowMode(null)
          }}
          onNodeClick={(_, node) => {
            if (arrowMode) {
              if (!arrowMode.from) setArrowMode({ from: node.id })
              else {
                connect(arrowMode.from, node.id)
                setArrowMode(null)
              }
              return
            }
            if (editingId && node.id !== editingId) setEditingId(null)
          }}
          onPaneContextMenu={(e) => menuAllowed(e as ReactMouseEvent) && openMenu(e as ReactMouseEvent, { kind: 'pane', at: rf.screenToFlowPosition({ x: e.clientX, y: e.clientY }) })}
          onNodeContextMenu={(e, node) => {
            if (!menuAllowed(e)) return
            const ids = node.selected ? nodesRef.current.filter((n) => n.selected).map((n) => n.id) : [node.id]
            if (!node.selected) selectOnly([node.id])
            openMenu(e, { kind: 'nodes', ids })
          }}
          onSelectionContextMenu={(e, selected) => menuAllowed(e) && openMenu(e, { kind: 'nodes', ids: selected.map((n) => n.id) })}
          onEdgeContextMenu={(e, edge) => {
            if (!menuAllowed(e)) return
            setEdges((es) => es.map((x) => (x.selected === (x.id === edge.id) ? x : { ...x, selected: x.id === edge.id })))
            openMenu(e, { kind: 'edge', id: edge.id })
          }}
          deleteKeyCode={['Backspace', 'Delete']}
          // The canvas runs behind the page header; saved viewports stay relative to the area below it
          onMoveEnd={(_, viewport) => void updateBoard(board.id, { viewport: { ...viewport, y: viewport.y - HEADER_HEIGHT } })}
          defaultViewport={{ ...board.viewport, y: board.viewport.y + HEADER_HEIGHT }}
          minZoom={0.1}
          maxZoom={2}
          zoomOnDoubleClick={false}
          onlyRenderVisibleElements
          colorMode={resolvedTheme === 'dark' ? 'dark' : 'light'}
          // In the corner, below the tool bar's height
          attributionPosition="bottom-right"
        >
          <Background gap={20} size={1} />
          <ZoomVar />
          <SnapGuides guides={guides} />
          <ZoomSlider minimap={minimap} onMinimapChange={setMinimap} />
          {minimap && nodes.length > 0 && (
            <MiniMap
              position="bottom-left"
              className={cn('overflow-hidden rounded-lg border shadow-sm', wide ? '!mb-16' : '!mb-[calc(15px+7rem)]')}
              ariaLabel="Minimap"
              pannable
              zoomable
              bgColor="var(--background)"
              maskColor="color-mix(in oklab, var(--muted) 70%, transparent)"
              nodeColor={(n) => {
                const d = n.data as BoardNode
                if (d.type === 'sticky') return `var(--c-${d.color}-soft)`
                if (d.type === 'frame') return d.color ? `var(--c-${d.color}-soft)` : 'var(--muted)'
                if (d.type === 'shape' || d.type === 'class') return d.color ? `var(--c-${d.color}-soft)` : 'var(--muted-foreground)'
                return 'var(--muted-foreground)'
              }}
              nodeBorderRadius={4}
            />
          )}
          {/* One row across the top: the title takes what the controls leave (and is cut off with … on a narrow
              canvas), so the two never overlap. Only the title and the controls take touches; the canvas between
              them still pans. */}
          <Panel position="top-left" className="pointer-events-none right-0 flex items-start gap-2">
            <div className="nodrag nopan nowheel pointer-events-auto min-w-0">
              <BoardTitle board={board} />
            </div>
            {/* Positioned, so the Find field opens under the controls, right-aligned */}
            <div className="nopan nowheel pointer-events-auto relative ml-auto flex shrink-0 gap-1.5">
              {nodes.length > 0 && <NodeSearch nodes={nodes} notes={notes} onFind={add.focusNode} />}
              {nodes.length > 1 && (
                <Tip label="Tidy up">
                  <Button variant="outline" size="icon-sm" className="nodrag bg-background shadow-sm" onClick={tidyUp} aria-label="Tidy up">
                    <LayoutGrid />
                  </Button>
                </Tip>
              )}
              <CardViewMenu value={noteView} onChange={setAllCardViews} />
            </div>
          </Panel>
          {arrowMode && (
            <Panel position="top-center" className="nodrag nopan !mt-[calc(3rem+4.25rem)]">
              <div role="status" className="flex items-center gap-2 rounded-full border bg-background py-1 pr-1 pl-3 text-sm shadow-md">
                {arrowMode.from ? 'Now click the item the arrow points to' : 'Click the item the arrow starts at'}
                <Button variant="ghost" size="xs" className="rounded-full" onClick={() => setArrowMode(null)}>
                  Cancel
                </Button>
              </div>
            </Panel>
          )}
          <SelectionToolbar
            hidden={interacting}
            actions={actions}
            onFrame={() => add.addFrame()}
            onDuplicate={clipboard.duplicate}
            onRemove={removeNodes}
          />
          <ToolDock
            arrowMode={!!arrowMode}
            canUndo={doc.canUndo}
            canRedo={doc.canRedo}
            onTool={(tool) => applyTool(tool)}
            shapeMenuOpen={shapeMenu}
            onShapeMenuOpenChange={(open) => {
              setShapeMenu(open)
              if (!open) shapeAt.current = undefined
            }}
            onShape={(kind) => addDiagramItem(kind, shapeAt.current)}
            onUndo={() => {
              finishTidy()
              doc.undo()
            }}
            onRedo={doc.redo}
          />
        </ReactFlow>
        {nodes.length === 0 && <BoardEmptyHint />}

        <PointMenu
          at={menu && { x: menu.x, y: menu.y }}
          label={menu ? menuLabel(menu.target, menuNodes.length) : 'Board'}
          entries={() => (menu ? menuEntries(menu.target, { nodes, edges, notes, board: context, actions }) : [])}
          onClose={() => setMenu(null)}
          returnFocus={() =>
            menuNodes.length ? container.current?.querySelector<HTMLElement>(`.react-flow__node[data-id="${CSS.escape(menuNodes[0])}"]`) : null
          }
        />
        <input
          ref={fileInput}
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          aria-hidden
          tabIndex={-1}
          onChange={(e) => {
            const files = [...(e.target.files ?? [])]
            e.target.value = ''
            if (files.length) void add.addImages(files, imageAt.current)
          }}
        />
        <NotePicker
          open={!!notePicker}
          onOpenChange={(open) => !open && setNotePicker(null)}
          excludeIds={noteIdsOnBoard}
          onPick={(noteId) => add.addNote(noteId, notePicker?.at)}
        />
        <ConnectPicker
          open={!!connectFromNode}
          title={`Connect “${connectFromNode ? itemLabel(connectFromNode.data, notes) : ''}” to…`}
          description="Pick the item the arrow points to."
          exclude={connectingFrom ? [connectingFrom] : []}
          nodes={nodes}
          notes={notes}
          onClose={() => setConnectingFrom(null)}
          onPick={(target) => connectingFrom && connect(connectingFrom, target)}
        />
        <ConnectPicker
          open={!!endEdge}
          title={edgeEnd?.end === 'source' ? 'Start the arrow at…' : 'Point the arrow to…'}
          description={edgeEnd?.end === 'source' ? 'Pick the item the arrow starts at.' : 'Pick the item the arrow points to.'}
          exclude={endEdge ? [edgeEnd?.end === 'source' ? endEdge.target : endEdge.source] : []}
          nodes={nodes}
          notes={notes}
          onClose={() => setEdgeEnd(null)}
          onPick={(nodeId) => edgeEnd && reconnectEdge(edgeEnd.id, edgeEnd.end, nodeId)}
        />
      </div>
    </BoardContext.Provider>
  )
}

/** The zoom as --board-zoom on the canvas, so titles can keep their size on screen when zoomed out (index.css) */
function ZoomVar() {
  const zoom = useStore((s) => s.transform[2])
  const canvas = useStore((s) => s.domNode)
  useLayoutEffect(() => canvas?.style.setProperty('--board-zoom', String(zoom)), [canvas, zoom])
  return null
}
