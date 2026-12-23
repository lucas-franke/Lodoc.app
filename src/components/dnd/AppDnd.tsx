import {
  DndContext,
  DragOverlay,
  MouseSensor,
  TouchSensor,
  pointerWithin,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragMoveEvent,
  type DragStartEvent,
} from '@dnd-kit/core'
import { FileText, Folder as FolderIcon, LayoutDashboard, Layers } from 'lucide-react'
import { useMemo, useRef, useState, type ReactNode } from 'react'
import { planDrop, TreeDndContext, type DndData, type DropPlan } from '@/components/sidebar/tree-dnd'
import { boardTitle, moveBoard } from '@/db/boards'
import { moveItems, type ItemRef } from '@/db/bulk'
import { noteTitle } from '@/db/notes'
import { placeFolder, placeNote } from '@/db/order'
import { DndRegistryContext, type CanvasDrop, type SidebarDnd } from './dnd-registry'

const EXPAND_DELAY = 600
// How a drag starts. Kept out of the component: with new ones each time, every row would render whenever the app does.
const MOUSE = { activationConstraint: { distance: 6 } }
const TOUCH = { activationConstraint: { delay: 250, tolerance: 8 } }
/** Notes dropped on a board together are laid out with this offset, so they don't land on top of each other */
const GROUP_OFFSET = 32
/** Touch: a row held still this long after it lifts (the sensor's 250ms) opens its menu, like a long press… */
const MENU_AFTER = 300
/** …and moving it further than this makes it a drag instead, which closes that menu again */
const HOLD_TOLERANCE = 8

const contextMenuOpen = () => !!document.querySelector('[data-slot="context-menu-content"], [data-slot="action-sheet"]')
/** Closes open menus as Escape does. Only `key` is set: dnd-kit cancels the drag on `code` Escape, the menus look at `key`. */
const closeMenus = () => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))

/** The dragged row as a selection item */
function itemOf(data: DndData | undefined): ItemRef | null {
  if (data?.type === 'note') return { kind: 'note', id: data.note.id }
  if (data?.type === 'folder') return { kind: 'folder', id: data.folder.id }
  if (data?.type === 'board') return { kind: 'board', id: data.board.id }
  return null
}

/** Rows win over the areas they sit in: pick the smallest droppable under the pointer. */
const smallestUnderPointer: CollisionDetection = (args) =>
  pointerWithin(args).sort((a, b) => {
    const area = (id: typeof a.id) => {
      const rect = args.droppableRects.get(id)
      return rect ? rect.width * rect.height : Infinity
    }
    return area(a.id) - area(b.id)
  })

/** Where the pointer is now, for both mouse and touch drags. */
function pointerPosition(activatorEvent: Event | null, delta: { x: number; y: number }) {
  const start = activatorEvent as MouseEvent | TouchEvent
  const touch = 'touches' in start ? start.touches[0] : undefined
  return {
    x: (touch ? touch.clientX : (start as MouseEvent).clientX) + delta.x,
    y: (touch ? touch.clientY : (start as MouseEvent).clientY) + delta.y,
  }
}

/**
 * One drag-and-drop layer for the whole app. Sidebar rows are draggable; they can be dropped on other
 * sidebar rows (reorder / move into a folder) or on the open board's canvas (adds the note as a card).
 * The sidebar and the board register themselves in a small registry (see dnd-registry.ts).
 */
export function AppDnd({ onNoteDroppedOnCanvas, children }: { onNoteDroppedOnCanvas?: () => void; children: ReactNode }) {
  const [active, setActive] = useState<DndData | null>(null)
  const [plan, setPlan] = useState<DropPlan | null>(null)
  // Dragging a selected row (with others selected) moves the whole selection
  const [group, setGroup] = useState<ItemRef[] | null>(null)
  const expandTimer = useRef<{ id: string; timer: number } | null>(null)
  // A drag ends with a click on the row's link; swallow it so dropping doesn't navigate
  const suppressClick = useRef(false)
  // Touch: opens the held row's menu unless the row moves first
  const holdTimer = useRef<number | undefined>(undefined)
  const clearHold = () => {
    window.clearTimeout(holdTimer.current)
    holdTimer.current = undefined
  }

  const sidebar = useRef<SidebarDnd | null>(null)
  const canvas = useRef<CanvasDrop | null>(null)
  const registry = useMemo(
    () => ({
      setSidebar: (value: SidebarDnd | null) => void (sidebar.current = value),
      setCanvas: (handler: CanvasDrop | null) => void (canvas.current = handler),
    }),
    [],
  )

  // Kept, so the sidebar's rows (which all read it) don't render again whenever the app does
  const indicator = plan?.indicator ?? null
  const tree = useMemo(() => ({ indicator }), [indicator])

  const sensors = useSensors(
    // Mouse + touch rather than pointer events: with pointer events, a touch drag gets cancelled
    // as soon as the browser starts scrolling. Small threshold so plain clicks still open notes.
    useSensor(MouseSensor, MOUSE),
    // On touch, a short press starts the drag; swiping still scrolls the sidebar
    useSensor(TouchSensor, TOUCH),
  )

  const clearExpandTimer = () => {
    if (expandTimer.current) window.clearTimeout(expandTimer.current.timer)
    expandTimer.current = null
  }

  const onMove = ({ active, over, activatorEvent, delta }: DragMoveEvent) => {
    // A touch drag that moves is a drag: its menu doesn't open, or closes if holding still opened it
    if ('touches' in activatorEvent && Math.hypot(delta.x, delta.y) > HOLD_TOLERANCE) {
      clearHold()
      if (contextMenuOpen()) closeMenus()
    }
    const data = active.data.current as DndData | undefined
    const overData = over?.data.current as DndData | undefined
    const side = sidebar.current
    // Nothing to plan over the canvas (or over nothing): no sidebar drop indicator
    if (!data || !over || !overData || overData.type === 'canvas' || !side) {
      setPlan(null)
      clearExpandTimer()
      return
    }
    const pointerY = pointerPosition(activatorEvent, delta).y
    const ratio = (pointerY - over.rect.top) / over.rect.height
    const next = planDrop(data, overData, ratio, side.folders, side.notes)
    setPlan((prev) =>
      prev?.indicator.id === next?.indicator.id &&
      prev?.indicator.position === next?.indicator.position &&
      prev?.index === next?.index &&
      prev?.parentId === next?.parentId
        ? prev
        : next,
    )

    // Hovering "inside" a collapsed folder opens it after a moment
    const folder =
      overData.type === 'folder' && next?.indicator.position === 'inside' && !overData.expanded ? overData.folder.id : null
    if (folder !== expandTimer.current?.id) {
      clearExpandTimer()
      if (folder) expandTimer.current = { id: folder, timer: window.setTimeout(() => side.onExpand(folder), EXPAND_DELAY) }
    }
  }

  const reset = () => {
    setActive(null)
    setGroup(null)
    setPlan(null)
    clearExpandTimer()
    clearHold()
  }

  return (
    <DndRegistryContext.Provider value={registry}>
      <DndContext
        sensors={sensors}
        collisionDetection={smallestUnderPointer}
        onDragStart={({ active, activatorEvent }: DragStartEvent) => {
          const data = (active.data.current as DndData) ?? null
          setActive(data)
          const item = itemOf(data ?? undefined)
          const selected = sidebar.current?.selected ?? []
          setGroup(item && selected.length > 1 && selected.some((s) => s.kind === item.kind && s.id === item.id) ? selected : null)
          suppressClick.current = true
          // Touch: a long press on a row opens its menu, as it does elsewhere. The row lifts first (so it can be
          // dragged right away); held still a moment longer, its menu opens beside the finger. The browser's own
          // long-press menu doesn't come reliably while a drag holds the touch, so it is asked for here.
          if (activatorEvent && 'touches' in activatorEvent) {
            const target = activatorEvent.target
            holdTimer.current = window.setTimeout(() => {
              holdTimer.current = undefined
              if (contextMenuOpen() || !(target instanceof Element)) return
              const { x, y } = pointerPosition(activatorEvent, { x: 0, y: 0 })
              target.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: x, clientY: y }))
            }, MENU_AFTER)
          }
        }}
        onDragMove={onMove}
        onDragOver={onMove}
        onDragEnd={({ active, over, activatorEvent, delta }) => {
          const current = plan
          const moving = group
          const data = active.data.current as DndData | undefined
          const overData = over?.data.current as DndData | undefined
          reset()
          if (overData?.type === 'canvas') {
            // Only notes go onto a board (a folder dropped there does nothing)
            const { x, y } = pointerPosition(activatorEvent, delta)
            const noteIds = moving ? moving.filter((i) => i.kind === 'note').map((i) => i.id) : data?.type === 'note' ? [data.note.id] : []
            if (noteIds.length && canvas.current) {
              noteIds.forEach((noteId, i) => canvas.current!({ noteId, x: x + i * GROUP_OFFSET, y: y + i * GROUP_OFFSET }))
              if (moving) sidebar.current?.clearSelection()
              onNoteDroppedOnCanvas?.()
            }
          } else if (current && moving) {
            // The whole selection goes where the dragged row would land (a folder, or the top level)
            void moveItems(moving, current.parentId)
            sidebar.current?.clearSelection()
            if (current.parentId) sidebar.current?.onExpand(current.parentId)
          } else if (current) {
            if (current.kind === 'note') void placeNote(current.id, current.parentId, current.index)
            else if (current.kind === 'board') void moveBoard(current.id, current.parentId)
            else void placeFolder(current.id, current.parentId, current.index)
            if (current.parentId) sidebar.current?.onExpand(current.parentId)
          }
          // If no click follows (pointer released outside the row), stop suppressing soon after
          window.setTimeout(() => (suppressClick.current = false), 50)
        }}
        onDragCancel={reset}
      >
        <TreeDndContext.Provider value={tree}>
          {/* display: contents, so this wrapper doesn't take part in the app's layout */}
          <div
            className="contents"
            onClickCapture={(e) => {
              if (suppressClick.current) {
                e.preventDefault()
                e.stopPropagation()
                suppressClick.current = false
              }
            }}
          >
            {children}
          </div>
        </TreeDndContext.Provider>
        {/* Above the phone sidebar (z-40), below menus (z-50): a row held still on a touch screen opens its menu
            while the row is lifted, and the menu stays readable */}
        <DragOverlay dropAnimation={null} zIndex={45}>
          {active && (active.type === 'note' || active.type === 'folder' || active.type === 'board') && (
            <div className="flex h-9 w-56 items-center gap-2 rounded-md border bg-popover px-2.5 text-sm text-popover-foreground shadow-md">
              {group ? (
                <>
                  <Layers className="size-4 shrink-0 text-muted-foreground" />
                  <span className="truncate">{group.length} items</span>
                </>
              ) : active.type === 'note' ? (
                <FileText className="size-4 shrink-0 text-muted-foreground" />
              ) : active.type === 'board' ? (
                <LayoutDashboard className="size-4 shrink-0 text-muted-foreground" />
              ) : (
                <FolderIcon className="size-4 shrink-0 text-muted-foreground" />
              )}
              {!group && (
                <span className="truncate">
                  {active.type === 'note' ? noteTitle(active.note) : active.type === 'board' ? boardTitle(active.board) : active.folder.name}
                </span>
              )}
            </div>
          )}
        </DragOverlay>
      </DndContext>
    </DndRegistryContext.Provider>
  )
}
