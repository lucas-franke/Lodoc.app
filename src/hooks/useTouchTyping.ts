import { useSyncExternalStore } from 'react'
import { isTouchScreen } from '@/lib/keyboard'

/** The visible height shrinks at least this much for an on-screen keyboard (more than a browser's address bar takes) */
const KEYBOARD = 150
/** Closing the keyboard can move the selection a little later; that isn't the start of typing again */
const SETTLE = 400

/** Checkboxes, sliders and the like take the focus too, but nobody types into them */
const NOT_TEXT = /^(checkbox|radio|range|color|file|button|submit|reset)$/

/** A text field, or the editor; not one in a dialog or popover of the app (the search), which has its own place */
function isTextField(el: Element) {
  const editable = (el as HTMLElement).isContentEditable || el.tagName === 'TEXTAREA' || (el.tagName === 'INPUT' && !NOT_TEXT.test((el as HTMLInputElement).type))
  if (!editable) return false
  return !!el.closest('.bn-root, .note-format-bar') || !el.closest('[role="dialog"], [role="alertdialog"], [data-slot="popover-content"]')
}

let typing = false
let keyboard = false
let closedAt = 0
/** The tallest the visible page has been at this width: without the keyboard */
let full = { width: 0, height: 0 }
const listeners = new Set<() => void>()

function set(nextTyping: boolean, nextKeyboard = keyboard) {
  if (nextTyping === typing && nextKeyboard === keyboard) return
  typing = nextTyping
  keyboard = nextKeyboard
  for (const listener of listeners) listener()
}

function onFocus() {
  const el = document.activeElement
  // A button or menu of the format bar works on the text: it isn't left for it
  if (typing && el?.closest('.note-format-bar, .bn-root [role="menu"], .bn-root [role="listbox"], .bn-root [role="dialog"]')) return
  set(!!el && isTextField(el))
}
/** focusout comes before the next element has the focus */
const onBlur = () => window.setTimeout(onFocus, 0)

/** With the keyboard closed (Android's Back) the text keeps the focus; a new cursor or a tapped image is work on it again */
function onSelection() {
  const el = document.activeElement
  if (typing || !el || !(el as HTMLElement).isContentEditable || Date.now() - closedAt < SETTLE) return
  set(isTextField(el))
}

/** The page may shrink for the keyboard or stay behind it (iOS): the visible part gets lower either way */
function onResize() {
  const { innerWidth: width } = window
  const height = window.visualViewport ? window.visualViewport.height * window.visualViewport.scale : window.innerHeight
  if (width !== full.width) full = { width, height }
  full.height = Math.max(full.height, height)
  const open = height < full.height - KEYBOARD
  if (open === keyboard) return
  if (!open) {
    closedAt = Date.now()
    return set(false, false)
  }
  set(!!document.activeElement && isTextField(document.activeElement), true)
}

function subscribe(listener: () => void) {
  if (!listeners.size && isTouchScreen()) {
    onResize()
    onFocus()
    document.addEventListener('focusin', onFocus)
    document.addEventListener('focusout', onBlur)
    document.addEventListener('selectionchange', onSelection)
    window.visualViewport?.addEventListener('resize', onResize)
  }
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
    if (listeners.size) return
    document.removeEventListener('focusin', onFocus)
    document.removeEventListener('focusout', onBlur)
    document.removeEventListener('selectionchange', onSelection)
    window.visualViewport?.removeEventListener('resize', onResize)
  }
}

/**
 * On a touch screen: whether you are writing on the page, in a field or the editor. The format bar is there then, and
 * what otherwise sits at the bottom steps aside. Ends when the on-screen keyboard closes, even if the text keeps the focus.
 */
export const useTouchTyping = () => useSyncExternalStore(subscribe, () => typing)

/** On a touch screen: whether the on-screen keyboard is open, also for a field in a dialog */
export const useTouchKeyboard = () => useSyncExternalStore(subscribe, () => keyboard)
