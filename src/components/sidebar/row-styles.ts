import { cn } from '@/lib/utils'

/** Sidebar row: 36px tall (40px on touch screens), whole row highlights on hover. */
export const rowClass = (active: boolean, dropInside = false, dragging = false, selected = false) =>
  cn(
    'sidebar-row group/row relative flex h-9 items-center pointer-coarse:h-10 gap-0.5 rounded-md pr-1 text-sm text-sidebar-foreground hover:bg-sidebar-accent',
    // row-current: the open page's row, the only one that shows its buttons on touch screens (rowActionsClass)
    active && 'row-current bg-sidebar-accent font-medium',
    // Drop target for "inside" and the row being dragged (its preview follows the pointer)
    dropInside && 'bg-sidebar-accent ring-2 ring-primary/50',
    dragging && 'opacity-40',
    // Multi-select: a tinted row with an outline, distinct from the open page
    selected && 'bg-primary/10 ring-1 ring-primary/40 ring-inset hover:bg-primary/15',
  )

/**
 * The link filling a row; focus ring for keyboard users. On touch screens a long press opens the row's menu, so
 * the browser shows no link preview and selects no text there.
 */
export const rowLinkClass =
  'flex h-full min-w-0 flex-1 items-center gap-2 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring/60 pointer-coarse:select-none pointer-coarse:[-webkit-touch-callout:none]'

/**
 * Row actions stay reachable: shown on hover, keyboard focus, or while their menu is open. On touch screens only the
 * open page's row shows them, so the list isn't a column of buttons; holding any row opens its menu (AppDnd).
 */
export const rowActionsClass =
  'hidden shrink-0 items-center group-hover/row:flex group-focus-within/row:flex pointer-coarse:group-[.row-current]/row:flex has-data-[state=open]:flex'

/** Row action buttons: 28px, and 40px where they are tapped, so a finger doesn't hit the neighbour */
export const rowActionButtonClass = 'pointer-coarse:size-10'

/** A row of the sidebar footer that is a button with its status on the right (Backup, Sync) */
export const footerRowClass =
  'flex h-9 w-full items-center gap-2 rounded-md px-2 text-sm text-sidebar-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring/60 pointer-coarse:h-10'
/** …when it needs a person: amber, with the filled alert icon */
export const footerWarningClass =
  'bg-amber-100 text-amber-900 hover:bg-amber-200/70 data-[state=open]:bg-amber-200/70 dark:bg-amber-400/15 dark:text-amber-200 dark:hover:bg-amber-400/25'

/** Status icons (e.g. pin) give way to the actions. */
export const rowStatusClass = 'group-hover/row:hidden group-focus-within/row:hidden pointer-coarse:group-[.row-current]/row:hidden'
