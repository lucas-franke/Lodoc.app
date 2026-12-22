import { Dialog } from 'radix-ui'
import { Check, ChevronLeft, ChevronRight } from 'lucide-react'
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import { cn } from '@/lib/utils'
import type { MenuEntry } from './ItemMenu'
import { tidyEntries } from './menu-entries'

type SubEntry = Extract<MenuEntry, { type: 'sub' }>

/** Dragging the sheet down further than this closes it */
const CLOSE_DRAG = 80

/**
 * An item's menu on a phone: a sheet from the bottom of the screen with rows big enough to tap, in place of a
 * dropdown that opens beside a "…" button with small entries (and a "Move to" list longer than the screen).
 * A submenu opens as a page of the sheet, with a way back; one with its own `page` shows that instead (the folder
 * picker of "Move to"). Drag the sheet down, tap beside it or press Escape to close it.
 */
export function ActionSheet({
  open,
  onOpenChange,
  entries,
  title,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  entries: MenuEntry[]
  title?: string
}) {
  const [page, setPage] = useState<SubEntry | null>(null)
  const [drag, setDrag] = useState(0)
  const dragStart = useRef<number | null>(null)
  const viewport = useVisibleViewport(open)

  // Each time it opens, it starts on its first page
  const [wasOpen, setWasOpen] = useState(open)
  if (open !== wasOpen) {
    setWasOpen(open)
    if (open) setPage(null)
  }
  // Opened by a long press, the sheet slides in under the finger, and lifting it would tap whatever is there. So taps
  // count only once a touch has started after it opened (or come from the keyboard, click detail 0).
  const armed = useRef(false)
  useEffect(() => {
    if (open) armed.current = false
  }, [open])
  const arm = () => void (armed.current = true)
  const tapped = (e: { detail: number }) => armed.current || e.detail === 0

  const close = () => onOpenChange(false)
  const shown = tidyEntries(page ? page.entries : entries, { keepPages: true })

  const onHandleDown = (e: ReactPointerEvent) => {
    dragStart.current = e.clientY
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  const onHandleMove = (e: ReactPointerEvent) => {
    if (dragStart.current !== null) setDrag(Math.max(0, e.clientY - dragStart.current))
  }
  const onHandleUp = () => {
    if (dragStart.current === null) return
    dragStart.current = null
    if (drag > CLOSE_DRAG) close()
    setDrag(0)
  }

  return (
    // Not modal: "Rename" focuses a text field while the sheet is still open (holdKeyboard), and a modal dialog
    // would take focus back, so the keyboard wouldn't open. The backdrop below stands in for the modal overlay.
    <Dialog.Root open={open} onOpenChange={onOpenChange} modal={false}>
      <Dialog.Portal>
        {open && (
          <div
            aria-hidden
            className="fixed inset-0 z-50 bg-black/40 animate-in fade-in-0"
            onPointerDown={arm}
            onClick={(e) => tapped(e) && close()}
          />
        )}
        <Dialog.Content
          data-slot="action-sheet"
          aria-describedby={undefined}
          onCloseAutoFocus={keepMovedFocus}
          // The backdrop closes it on a tap; anything else outside (e.g. the field Rename just focused) doesn't
          onInteractOutside={(e) => e.preventDefault()}
          onPointerDownCapture={arm}
          onClickCapture={(e) => {
            if (tapped(e)) return
            e.preventDefault()
            e.stopPropagation()
          }}
          className={cn(
            'fixed inset-x-0 z-50 mx-auto flex max-w-lg flex-col rounded-t-2xl border-t bg-popover text-popover-foreground shadow-2xl outline-none',
            'pb-[max(0.5rem,env(safe-area-inset-bottom))] data-[state=open]:animate-in data-[state=open]:slide-in-from-bottom-10 data-[state=closed]:animate-out data-[state=closed]:fade-out-0',
            !drag && 'transition-transform duration-200',
          )}
          style={{
            bottom: viewport.bottom,
            // A page with a search field gets the room above the keyboard; a list of actions only what it needs
            ...(page?.page ? { height: Math.min(viewport.height * 0.9, viewport.height - 24) } : { maxHeight: viewport.height * 0.85 }),
            transform: drag ? `translateY(${drag}px)` : undefined,
          }}
        >
          <div
            className="flex shrink-0 cursor-grab touch-none flex-col items-center pt-2"
            onPointerDown={onHandleDown}
            onPointerMove={onHandleMove}
            onPointerUp={onHandleUp}
            onPointerCancel={onHandleUp}
          >
            <span aria-hidden className="h-1 w-10 rounded-full bg-muted-foreground/40" />
            <div className="flex min-h-12 w-full items-center gap-1 px-2">
              {page ? (
                <button
                  type="button"
                  onClick={() => setPage(null)}
                  aria-label="Back"
                  className="grid size-11 shrink-0 place-items-center rounded-full active:bg-accent"
                >
                  <ChevronLeft className="size-5" />
                </button>
              ) : (
                <span className="w-2" />
              )}
              <Dialog.Title className={cn('min-w-0 flex-1 truncate font-semibold', !page && !title && 'sr-only')}>
                {page?.label ?? title ?? 'Actions'}
              </Dialog.Title>
            </div>
          </div>

          {page?.page ? (
            page.page(close)
          ) : (
            <div className="scroll-driven:scroll-fade-b min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 pb-1">
              {shown.map((entry, i) => {
                if (entry.type === 'separator') return <div key={i} role="separator" className="mx-3 my-1 h-px bg-border" />
                if (entry.type === 'sub') {
                  return (
                    <SheetRow key={i} icon={entry.icon} label={entry.label} onClick={() => setPage(entry)}>
                      <ChevronRight className="size-(--icon-sm) text-muted-foreground" aria-hidden />
                    </SheetRow>
                  )
                }
                return (
                  <SheetRow
                    key={i}
                    icon={entry.icon}
                    swatch={entry.swatch}
                    label={entry.label}
                    destructive={entry.destructive}
                    disabled={entry.disabled}
                    checked={entry.checked}
                    onClick={() => {
                      // During the tap, so what it does (e.g. holdKeyboard for Rename) still counts as the tap's
                      entry.onSelect()
                      close()
                    }}
                  />
                )
              })}
            </div>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

function SheetRow({
  icon: Icon,
  swatch,
  label,
  destructive,
  disabled,
  checked,
  onClick,
  children,
}: {
  icon?: Extract<MenuEntry, { type: 'item' }>['icon']
  swatch?: string
  label: string
  destructive?: boolean
  disabled?: boolean
  checked?: boolean
  onClick: () => void
  children?: ReactNode
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      role={checked !== undefined ? 'menuitemcheckbox' : undefined}
      aria-checked={checked}
      className={cn(
        'flex min-h-12 w-full items-center gap-3.5 rounded-xl px-3 text-left text-base outline-none focus-visible:bg-accent active:bg-accent disabled:opacity-50',
        destructive && 'text-destructive',
      )}
    >
      {swatch ? (
        <span aria-hidden className="size-5 shrink-0 rounded-full border border-foreground/15" style={{ background: swatch }} />
      ) : Icon ? (
        <Icon className="size-5 shrink-0 opacity-80" aria-hidden />
      ) : (
        <span className="w-5 shrink-0" />
      )}
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {checked && <Check className="size-(--icon-sm)" aria-hidden />}
      {children}
    </button>
  )
}

/**
 * What the on-screen keyboard leaves of the screen: its height, and how far above the bottom of the page it ends.
 * The page doesn't shrink for the keyboard on iOS, so a sheet fixed to the bottom would sit behind it.
 */
function useVisibleViewport(active: boolean) {
  const read = () => {
    const vv = window.visualViewport
    if (!vv) return { height: window.innerHeight, bottom: 0 }
    return { height: vv.height, bottom: Math.max(0, window.innerHeight - vv.height - vv.offsetTop) }
  }
  const [value, setValue] = useState(read)
  useEffect(() => {
    const vv = window.visualViewport
    if (!active || !vv) return
    const update = () => setValue(read())
    update()
    vv.addEventListener('resize', update)
    vv.addEventListener('scroll', update)
    return () => {
      vv.removeEventListener('resize', update)
      vv.removeEventListener('scroll', update)
    }
  }, [active])
  return value
}

/** Like the menus: focus doesn't go back to the "…" button when the chosen action moved it into a text field */
function keepMovedFocus(event: Event) {
  const el = document.activeElement as HTMLElement | null
  if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)) event.preventDefault()
}
