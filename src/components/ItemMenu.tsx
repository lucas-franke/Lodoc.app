import type { LucideIcon } from 'lucide-react'
import { useRef, useState, type CSSProperties, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Slot } from 'radix-ui'
import { ActionSheet } from '@/components/ActionSheet'
import { tidyEntries } from '@/components/menu-entries'
import {
  ContextMenu,
  ContextMenuCheckboxItem,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuShortcut,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger,
  ContextMenuTrigger,
} from '@/components/ui/context-menu'
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { useWideScreen } from '@/hooks/useWideScreen'
import { isTouchScreen, shortcutLabel } from '@/lib/keyboard'

export type MenuEntry =
  | {
      type: 'item'
      label: string
      icon?: LucideIcon
      onSelect: () => void
      destructive?: boolean
      indent?: number
      /** Its keyboard shortcut, written like "Ctrl D" (shown on this keyboard's keys; not on touch screens) */
      shortcut?: string
      disabled?: boolean
      /** A choice that is on or off (a ✓ when on) */
      checked?: boolean
      /** A colour dot in place of an icon (a CSS colour) */
      swatch?: string
    }
  | { type: 'separator' }
  | {
      type: 'sub'
      label: string
      icon?: LucideIcon
      entries: MenuEntry[]
      /**
       * What the phone's sheet (ActionSheet) shows for it instead of `entries`, e.g. the folder picker of "Move to".
       * `close` closes the sheet. The menus on wider screens keep to `entries`.
       */
      page?: (close: () => void) => ReactNode
    }


const parts = {
  context: {
    Item: ContextMenuItem,
    CheckboxItem: ContextMenuCheckboxItem,
    Shortcut: ContextMenuShortcut,
    Separator: ContextMenuSeparator,
    Sub: ContextMenuSub,
    SubTrigger: ContextMenuSubTrigger,
    SubContent: ContextMenuSubContent,
  },
  dropdown: {
    Item: DropdownMenuItem,
    CheckboxItem: DropdownMenuCheckboxItem,
    Shortcut: DropdownMenuShortcut,
    Separator: DropdownMenuSeparator,
    Sub: DropdownMenuSub,
    SubTrigger: DropdownMenuSubTrigger,
    SubContent: DropdownMenuSubContent,
  },
}

export function MenuEntries({ entries: rawEntries, kind }: { entries: MenuEntry[]; kind: keyof typeof parts }) {
  const P = parts[kind]
  // Phones get a sheet instead (ActionSheet), where a submenu opens as a page of its own
  const entries = tidyEntries(rawEntries)
  return entries.map((entry, i) => {
    if (entry.type === 'separator') return <P.Separator key={i} />
    if (entry.type === 'sub') {
      return (
        <P.Sub key={i}>
          <P.SubTrigger>
            {entry.icon && <entry.icon />}
            {entry.label}
          </P.SubTrigger>
          <P.SubContent className="max-h-80 overflow-y-auto">
            <MenuEntries entries={entry.entries} kind={kind} />
          </P.SubContent>
        </P.Sub>
      )
    }
    const content = (
      <>
        {entry.swatch ? (
          <span aria-hidden className="size-3.5 shrink-0 rounded-full border border-foreground/15" style={{ background: entry.swatch }} />
        ) : (
          entry.icon && <entry.icon />
        )}
        {entry.label}
        {entry.shortcut && <P.Shortcut>{shortcutLabel(entry.shortcut)}</P.Shortcut>}
      </>
    )
    if (entry.checked !== undefined) {
      return (
        <P.CheckboxItem key={i} checked={entry.checked} disabled={entry.disabled} onSelect={entry.onSelect}>
          {content}
        </P.CheckboxItem>
      )
    }
    return (
      <P.Item
        key={i}
        variant={entry.destructive ? 'destructive' : 'default'}
        disabled={entry.disabled}
        onSelect={entry.onSelect}
        style={entry.indent ? { paddingLeft: `${0.5 + entry.indent * 0.75}rem` } : undefined}
      >
        {content}
      </P.Item>
    )
  })
}

/**
 * Menus return focus to their trigger when closing. Skip that when the chosen action already
 * moved focus into a text field (e.g. an inline rename input), or it would be blurred right away.
 */
function keepMovedFocus(event: Event) {
  const el = document.activeElement as HTMLElement | null
  if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)) event.preventDefault()
}

/**
 * On touch screens the menus don't trap focus: "Rename" focuses a text field while the menu is still open
 * (see holdKeyboard), and a trapped menu would pull focus back, so the keyboard wouldn't open.
 */
const modal = () => !isTouchScreen()

/** Touch: holding a row this long opens its menu (as the right-click menu does on its own) */
const LONG_PRESS = 700
/** …unless the finger moves further than this first (scrolling) */
const LONG_PRESS_SLOP = 10

/**
 * Wraps a row with a right-click menu; the same entries can be shown in a "…" dropdown.
 * On phones it is a sheet from the bottom instead (ActionSheet), opened by a long press.
 */
export function RowContextMenu({ entries, title, children }: { entries: MenuEntry[]; title?: string; children: ReactNode }) {
  const wide = useWideScreen()
  if (!wide) return <SheetOnLongPress entries={entries} title={title}>{children}</SheetOnLongPress>
  return (
    <ContextMenu modal={modal()}>
      <ContextMenuTrigger asChild>{children}</ContextMenuTrigger>
      <ContextMenuContent className="w-56" onCloseAutoFocus={keepMovedFocus}>
        <MenuEntries entries={entries} kind="context" />
      </ContextMenuContent>
    </ContextMenu>
  )
}

/**
 * Opens the sheet on a "contextmenu" event (a right click, Android's long press, or the one the sidebar's drag layer
 * sends when a row is held still) and on a long press of its own, which iOS doesn't turn into "contextmenu".
 */
function SheetOnLongPress({ entries, title, children }: { entries: MenuEntry[]; title?: string; children: ReactNode }) {
  const [open, setOpen] = useState(false)
  const press = useRef<{ x: number; y: number; timer: number } | null>(null)
  // The finger lifting after a long press must not also follow the row's link
  const swallowClick = useRef(0)
  const cancel = () => {
    if (press.current) window.clearTimeout(press.current.timer)
    press.current = null
  }
  const show = () => {
    cancel()
    swallowClick.current = Date.now()
    setOpen(true)
  }
  return (
    <>
      <Slot.Root
        onContextMenu={(e: ReactMouseEvent) => {
          e.preventDefault()
          show()
        }}
        onPointerDown={(e: ReactPointerEvent) => {
          if (e.pointerType === 'mouse') return
          cancel()
          press.current = { x: e.clientX, y: e.clientY, timer: window.setTimeout(show, LONG_PRESS) }
        }}
        onPointerMove={(e: ReactPointerEvent) => {
          if (press.current && Math.hypot(e.clientX - press.current.x, e.clientY - press.current.y) > LONG_PRESS_SLOP) cancel()
        }}
        onPointerUp={cancel}
        onPointerCancel={cancel}
        onClickCapture={(e: ReactMouseEvent) => {
          if (Date.now() - swallowClick.current < 1000) {
            e.preventDefault()
            e.stopPropagation()
          }
        }}
      >
        {children}
      </Slot.Root>
      <ActionSheet open={open} onOpenChange={setOpen} entries={entries} title={title} />
    </>
  )
}

export function RowDropdownMenu({
  entries,
  trigger,
  align = 'start',
  title,
}: {
  entries: MenuEntry[]
  trigger: ReactNode
  align?: 'start' | 'end'
  /** The sheet's heading on phones (what the menu is about) */
  title?: string
}) {
  const wide = useWideScreen()
  const [sheetOpen, setSheetOpen] = useState(false)
  if (!wide) {
    return (
      <>
        <Slot.Root
          aria-haspopup="dialog"
          aria-expanded={sheetOpen}
          data-state={sheetOpen ? 'open' : 'closed'}
          onClick={(e: ReactMouseEvent) => {
            // The "…" sits on a row or card that is a link itself
            e.preventDefault()
            e.stopPropagation()
            setSheetOpen(true)
          }}
        >
          {trigger}
        </Slot.Root>
        <ActionSheet open={sheetOpen} onOpenChange={setSheetOpen} entries={entries} title={title} />
      </>
    )
  }
  return (
    <DropdownMenu modal={modal()}>
      <DropdownMenuTrigger asChild>{trigger}</DropdownMenuTrigger>
      <DropdownMenuContent align={align} className="w-56" onCloseAutoFocus={keepMovedFocus}>
        <MenuEntries entries={entries} kind="dropdown" />
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/**
 * A menu that opens at a point on the screen rather than at a button: the right-click menu of a canvas, opened by
 * the page itself (a long press, Shift+F10), which a ContextMenu can't do. `at` null = closed. When it closes, focus
 * goes to `returnFocus` (the item it was about), unless the chosen action moved it into a text field.
 */
export function PointMenu({
  at,
  entries,
  label,
  onClose,
  returnFocus,
}: {
  at: { x: number; y: number } | null
  /** Worked out when the menu opens */
  entries: () => MenuEntry[]
  label: string
  onClose: () => void
  returnFocus?: () => HTMLElement | null | undefined
}) {
  const wide = useWideScreen()
  // Worked out once as it opens, and kept while the sheet slides away so it doesn't empty first
  const [shown, setShown] = useState<{ at: typeof at; entries: MenuEntry[] }>({ at: null, entries: [] })
  if (!wide && at !== shown.at) setShown({ at, entries: at ? entries() : shown.entries })
  const anchor: CSSProperties = { position: 'fixed', left: at?.x ?? 0, top: at?.y ?? 0, width: 0, height: 0, pointerEvents: 'none' }
  if (!wide) {
    return <ActionSheet open={!!at} onOpenChange={(open) => !open && onClose()} entries={shown.entries} title={label} />
  }
  return (
    <DropdownMenu open={!!at} onOpenChange={(open) => !open && onClose()} modal={modal()}>
      {/* In the body: fixed to the screen whatever the page around the canvas does */}
      {createPortal(
        <DropdownMenuTrigger asChild>
          <span aria-hidden tabIndex={-1} style={anchor} />
        </DropdownMenuTrigger>,
        document.body,
      )}
      <DropdownMenuContent
        align="start"
        sideOffset={2}
        collisionPadding={8}
        aria-label={label}
        className="w-60"
        onCloseAutoFocus={(e) => {
          keepMovedFocus(e)
          if (e.defaultPrevented) return
          // Not to the invisible anchor: to the item the menu was about, or nowhere in particular (the page)
          e.preventDefault()
          const el = returnFocus?.()
          if (el) el.focus({ preventScroll: true })
          else (document.activeElement as HTMLElement | null)?.blur?.()
        }}
      >
        {at && <MenuEntries entries={entries()} kind="dropdown" />}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
