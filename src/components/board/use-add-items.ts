import { useReactFlow, type XYPosition } from '@xyflow/react'
import { nanoid } from 'nanoid'
import { useCallback, type RefObject } from 'react'
import { addImageAsset } from '@/db/assets'
import { BOARD_COLORS, type BoardColor, type BoardNode, type NoteCardView, type ShapeKind } from '@/db/schema'
import { CLASS_INFO, SHAPES, USE_CASE } from './shapes'
import { motionMs } from '@/lib/joy'
import { notify } from '@/lib/notify'
import { HEADER_HEIGHT } from './board-context'
import { DEFAULT_CARD_HEIGHT, TITLE_HEIGHT, framesFirst, toFlowNode } from './flow'
import { bounds } from './geometry'
import type { BoardDocument } from './use-board-document'

const STICKY_COLOR_KEY = 'localnotes:stickyColor'
export const STICKY_SIZE = 200

/** New sticky notes come in the colour last picked for one */
export function lastStickyColor(): BoardColor {
  try {
    const saved = localStorage.getItem(STICKY_COLOR_KEY)
    return BOARD_COLORS.find((c) => c === saved) ?? 'butter'
  } catch {
    return 'butter'
  }
}

export function rememberStickyColor(color: BoardColor) {
  try {
    localStorage.setItem(STICKY_COLOR_KEY, color)
  } catch {
    // the default colour next time
  }
}

/** Adding things to the board: where they go, and each kind of item */
export function useAddItems(
  doc: BoardDocument,
  container: RefObject<HTMLDivElement | null>,
  { noteView, settle }: { noteView: NoteCardView; settle: (ids: string[]) => void },
) {
  const rf = useReactFlow()
  const { nodesRef, setNodes, commit, setEditingId } = doc

  const viewportCenter = useCallback((): XYPosition => {
    // The visible middle: the part of the canvas below the header that floats over it
    const r = container.current!.getBoundingClientRect()
    return rf.screenToFlowPosition({ x: r.left + r.width / 2, y: r.top + HEADER_HEIGHT + (r.height - HEADER_HEIGHT) / 2 })
  }, [rf, container])

  /**
   * Top-left for a new item. Dropped somewhere (`at`): right there, nudged so it never lands exactly on
   * another item. Added with a button: the free spot closest to the middle of the view, so items don't pile
   * up; frames don't count as taken, since items are meant to go inside them.
   */
  const place = useCallback(
    (size: { width: number; height: number }, at?: XYPosition) => {
      if (at) {
        let x = at.x - size.width / 2
        let y = at.y - size.height / 2
        while (nodesRef.current.some((n) => Math.abs(n.position.x - x) < 12 && Math.abs(n.position.y - y) < 12)) {
          x += 24
          y += 24
        }
        return { x, y }
      }
      const GAP = 24
      const center = viewportCenter()
      const taken = nodesRef.current
        .filter((n) => n.type !== 'frame')
        .map((n) => ({
          x: n.position.x,
          y: n.position.y,
          // What is drawn (React Flow's measurement): a text item grows past its set height with its text
          w: rf.getInternalNode(n.id)?.measured.width ?? n.width ?? n.data.width,
          h: rf.getInternalNode(n.id)?.measured.height ?? n.height ?? n.data.height,
        }))
      const free = (x: number, y: number) =>
        taken.every((t) => x + size.width + GAP <= t.x || t.x + t.w + GAP <= x || y + size.height + GAP <= t.y || t.y + t.h + GAP <= y)
      // Candidate spots on a grid of the item's own size around the middle, nearest first
      const stepX = size.width + GAP
      const stepY = size.height + GAP
      const spots: XYPosition[] = []
      for (let i = -6; i <= 6; i++) for (let j = -6; j <= 6; j++) spots.push({ x: center.x - size.width / 2 + i * stepX, y: center.y - size.height / 2 + j * stepY })
      const distance = (s: XYPosition) => Math.hypot(s.x + size.width / 2 - center.x, s.y + size.height / 2 - center.y)
      spots.sort((a, b) => distance(a) - distance(b))
      return spots.find((s) => free(s.x, s.y)) ?? { x: center.x - size.width / 2, y: center.y - size.height / 2 }
    },
    [viewportCenter, rf, nodesRef],
  )

  /** Adds an item, selects it (and only it). Text items are not saved until they have text. */
  const addNode = useCallback(
    (node: BoardNode, { persist = true } = {}) => {
      const next = framesFirst([
        ...nodesRef.current.map((n) => (n.selected ? { ...n, selected: false } : n)),
        { ...toFlowNode(node), selected: true },
      ])
      if (persist) commit(next)
      else setNodes(next)
      settle([node.id])
    },
    [commit, settle, nodesRef, setNodes],
  )

  /** Selects an item (only it) and zooms to it, also when it is far outside the view. */
  const focusNode = useCallback(
    (id: string) => {
      setNodes((ns) => ns.map((n) => ({ ...n, selected: n.id === id })))
      void rf.fitView({ nodes: [{ id }], duration: motionMs(300), padding: 0.4, maxZoom: 1 })
    },
    [rf, setNodes],
  )

  const addNote = useCallback(
    (noteId: string, at?: XYPosition) => {
      const existing = nodesRef.current.find((n) => n.data.type === 'note' && n.data.noteId === noteId)
      if (existing) {
        // One card per note per board: show the one that is already there
        focusNode(existing.id)
        return
      }
      const collapsed = noteView === 'title'
      const size = { width: 300, height: collapsed ? TITLE_HEIGHT : DEFAULT_CARD_HEIGHT }
      addNode({
        id: nanoid(),
        type: 'note',
        noteId,
        ...(noteView === 'full' ? {} : { view: noteView }),
        ...(collapsed ? { restoreHeight: DEFAULT_CARD_HEIGHT } : {}),
        ...place(size, at),
        ...size,
      })
    },
    [addNode, place, focusNode, noteView, nodesRef],
  )

  /** A text item, edited right away; `text` given (pasted): saved at once, not edited */
  const addText = useCallback(
    (at?: XYPosition, text?: string) => {
      const id = nanoid()
      if (text !== undefined) {
        const long = text.length > 80 || text.includes('\n')
        const size = { width: long ? 320 : 240, height: long ? 120 : 48 }
        addNode({ id, type: 'text', text, size: long ? 's' : 'm', ...place(size, at), ...size })
        return
      }
      const size = { width: 240, height: 48 }
      // Room for a line of text: an empty text item is shorter than it will be once typed in
      addNode({ id, type: 'text', text: '', size: 'm', ...place({ ...size, height: 80 }, at), ...size }, { persist: false })
      setEditingId(id)
    },
    [addNode, place, setEditingId],
  )

  /** A sticky note in the colour last used, edited right away (an empty one stays: it is something to see) */
  const addSticky = useCallback(
    (at?: XYPosition) => {
      const id = nanoid()
      const size = { width: STICKY_SIZE, height: STICKY_SIZE }
      addNode({ id, type: 'sticky', text: '', color: lastStickyColor(), ...place(size, at), ...size })
      setEditingId(id)
    },
    [addNode, place, setEditingId],
  )

  const addImages = useCallback(
    async (files: File[], at?: XYPosition) => {
      for (const file of files) {
        try {
          const asset = await addImageAsset(file)
          // Show at most 320 px on the long side (and at least 96, so tiny icons can still be grabbed)
          const side = Math.max(asset.width, asset.height)
          const scale = Math.min(Math.max(side, 96), 320) / side
          const size = { width: Math.round(asset.width * scale), height: Math.round(asset.height * scale) }
          addNode({ id: nanoid(), type: 'image', assetId: asset.id, ...place(size, at), ...size })
        } catch (error) {
          notify(error instanceof Error ? error.message : 'Could not add the image.', { level: 'error' })
        }
      }
    },
    [addNode, place],
  )

  /** A frame around the selected items, or an empty one (in the view, or at `at`); its name is edited right away */
  const addFrame = useCallback(
    (at?: XYPosition) => {
      const selected = nodesRef.current.filter((n) => n.selected)
      let box = { width: 560, height: 360, ...place({ width: 560, height: 360 }, at) }
      if (selected.length && !at) {
        const PAD = 32
        const around = bounds(
          selected.map((n) => ({
            x: n.position.x,
            y: n.position.y,
            width: n.width ?? n.measured?.width ?? n.data.width,
            height: n.height ?? n.measured?.height ?? n.data.height,
          })),
        )
        // Extra room at the top for the frame's name
        box = { x: around.x - PAD, y: around.y - PAD - 40, width: around.width + 2 * PAD, height: around.height + 2 * PAD + 40 }
      }
      const id = nanoid()
      addNode({ id, type: 'frame', title: '', ...box })
      setEditingId(id)
    },
    [addNode, place, nodesRef, setEditingId],
  )

  /** A diagram shape (or a use case, a wider ellipse); one that holds text is edited right away */
  const addShape = useCallback(
    (kind: ShapeKind | 'usecase', at?: XYPosition) => {
      const shape: ShapeKind = kind === 'usecase' ? 'ellipse' : kind
      const info = SHAPES[shape]
      const size = kind === 'usecase' ? USE_CASE.size : info.size
      const id = nanoid()
      addNode({ id, type: 'shape', shape, text: info.text ?? '', ...place(size, at), ...size })
      if (!info.noText && !info.text) setEditingId(id)
    },
    [addNode, place, setEditingId],
  )

  /** A UML class box, its name edited right away */
  const addClass = useCallback(
    (at?: XYPosition) => {
      const id = nanoid()
      const size = CLASS_INFO.size
      addNode({ id, type: 'class', name: '', attributes: '', methods: '', ...place(size, at), ...size })
      setEditingId(id)
    },
    [addNode, place, setEditingId],
  )

  return { viewportCenter, place, addNode, focusNode, addNote, addText, addSticky, addImages, addFrame, addShape, addClass }
}

export type AddItems = ReturnType<typeof useAddItems>
