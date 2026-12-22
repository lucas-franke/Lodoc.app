import { useCallback, useEffect, useRef } from 'react'
import { toast, useSonner } from 'sonner'
import { Toaster } from '@/components/ui/sonner'

/** What has the keyboard focus in the messages. Not after a click: that would keep a message open for good. */
const FOCUSED = '[data-sonner-toaster]:focus-visible, [data-sonner-toaster] :focus-visible'

/**
 * Messages wait while the keyboard focus is in them, as they do under the mouse: sonner itself only waits for the
 * mouse and Alt+T, so one could close while you are on its Undo. There is no option for it, so its list is told that
 * the mouse is on it, and that it left. `check` compares that with where the focus is; it is called whenever that
 * may have changed.
 */
function useHoldWhileFocused(toasts: unknown) {
  const ref = useRef<HTMLDivElement>(null)
  const holding = useRef(false)
  const check = useCallback(() => {
    // Once the focus has arrived, and after sonner's own reaction
    setTimeout(() => {
      const list = ref.current?.querySelector('[data-sonner-toaster]')
      const focused = !!ref.current?.querySelector(FOCUSED)
      if (focused) list?.dispatchEvent(new MouseEvent('mousemove', { bubbles: true }))
      else if (holding.current && !list?.matches(':hover')) list?.dispatchEvent(new MouseEvent('mouseout', { bubbles: true, relatedTarget: document.body }))
      holding.current = focused
    })
  }, [])
  // A message that came or went: sonner lets go when only one is left, and the focused one may be gone
  useEffect(check, [check, toasts])
  return { ref, onFocus: check, onBlur: check, onMouseLeave: check }
}

/**
 * The app's notifications (shown with `notify`). They close by themselves, except errors, and everything stays
 * readable in Activity. In the bottom-right corner, beside the page rather than over the text (phones: full
 * width at the bottom, sonner's own layout below 600px). When several are showing, a small "Clear all" button sits
 * just below the stack (which moves up to make room), never covering the newest one: centred under it, at the
 * 24px offset plus half the 356px toast width. All of it stays above what a page fixes to the bottom of the
 * screen (`useBottomUi`).
 */
export function Notifications() {
  const { toasts } = useSonner()
  const many = toasts.length >= 2
  const hold = useHoldWhileFocused(toasts)
  return (
    <>
      <div className="contents" data-notifications {...hold}>
        <Toaster
          position="bottom-right"
          closeButton
          offset={{ bottom: `calc(${many ? 60 : 24}px + var(--toast-lift, 0px))` }}
          mobileOffset={{ bottom: `calc(${many ? 52 : 16}px + var(--toast-lift, 0px) + env(safe-area-inset-bottom))` }}
        />
      </div>
      {many && (
        <button
          type="button"
          onClick={() => toast.dismiss()}
          data-notifications
          className="fixed bottom-[calc(1rem+var(--toast-lift,0px)+env(safe-area-inset-bottom))] left-1/2 z-[999999999] -translate-x-1/2 min-[600px]:right-[202px] min-[600px]:left-auto min-[600px]:translate-x-1/2 rounded-full border bg-popover px-3 py-1 text-xs text-popover-foreground shadow-sm outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/60 max-sm:bottom-[calc(0.75rem+var(--toast-lift,0px))]"
        >
          Clear all ({toasts.length})
        </button>
      )}
    </>
  )
}
