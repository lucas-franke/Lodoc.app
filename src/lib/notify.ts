import { toast, type ExternalToast } from 'sonner'
import { logActivity } from '@/db/activity'
import { offerUndo, runUndo } from './activity-undo'

type Options = {
  level?: 'success' | 'error' | 'info'
  action?: { label: string; onClick: () => void }
  /**
   * An Undo button here and, once this has closed, on the line in Activity: for what has no other lasting way back
   * (deletions have the Trash). `entry`: the line's id when it is `logged` already.
   */
  undo?: { run: () => void | Promise<void>; entry?: string }
  /** Replaces a toast that is showing (e.g. "Preparing download…") */
  id?: string | number
  /** Already in Activity as a change (e.g. "Moved to Trash"), so the message isn't logged a second time */
  logged?: boolean
  /** Stays until it is closed, like an error: for an Undo that mustn't slip away (a replaced backup) */
  stay?: boolean
}

/** How long a message with a button (Undo, Open) stays; plain ones use sonner's default (4s) */
const WITH_ACTION = 8000
/** The first message with its explanation: time to read both, without staying in the way */
const WITH_HINT = 15000

const HINT_KEY = 'localnotes:toastHintSeen'
const HINT =
  "From now on, messages like this close by themselves. You'll find them all under Activity in the sidebar."
let hintShowing = false

function hintSeen() {
  try {
    return localStorage.getItem(HINT_KEY) === '1'
  } catch {
    return true
  }
}

function rememberHint() {
  hintShowing = false
  try {
    localStorage.setItem(HINT_KEY, '1')
  } catch {
    // shown again next time
  }
}

/**
 * Shows a message and keeps it in Activity, so a message that closes by itself is never lost: everything
 * but errors closes after a few seconds (paused while the mouse or the keyboard focus is on it, see
 * Notifications.tsx), errors stay until closed. The first message that closes by itself explains this and stays a little longer; it is shown once.
 */
export function notify(text: string, { level = 'info', action, undo, id, logged = false, stay = false }: Options = {}) {
  const entry = logged ? undo?.entry : logActivity({ kind: 'message', text, level })
  if (undo) action = { label: 'Undo', onClick: () => (entry ? runUndo(entry) : void undo.run()) }
  const stays = stay || level === 'error'
  const options: ExternalToast = { id, action, duration: stays ? Infinity : action ? WITH_ACTION : undefined }

  // Not on a message that stays until closed: "messages like this close by themselves" wouldn't be true
  if (!stays && !hintShowing && !hintSeen()) {
    hintShowing = true
    Object.assign(options, {
      description: HINT,
      duration: WITH_HINT,
      action: action && {
        ...action,
        onClick: () => {
          rememberHint()
          action.onClick()
        },
      },
      cancel: { label: 'Got it', onClick: rememberHint },
      onDismiss: rememberHint,
      onAutoClose: rememberHint,
    } satisfies ExternalToast)
  }

  const show = level === 'success' ? toast.success : level === 'error' ? toast.error : toast
  const shown = show(text, options)
  if (undo && entry) {
    offerUndo(entry, () => {
      // Used in Activity while the message is still showing: its button would do nothing anymore
      toast.dismiss(shown)
      return undo.run()
    })
  }
  return shown
}
