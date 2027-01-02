import { Search, SquarePen } from 'lucide-react'
import { useBottomUi } from '@/hooks/useBottomUi'

/**
 * Phones: Search and New note, floating at the bottom of the page in reach of the thumb, while the page fades out
 * behind them (page-fade in index.css). On wider screens both are in the sidebar, or in the header while that is
 * hidden. Boards have their own tool bar there, and while you write in a note its format bar takes this place.
 */
export function PageBar({ newNoteLabel, onSearch, onNewNote }: { newNoteLabel: string; onSearch: () => void; onNewNote: () => void }) {
  useBottomUi('page-bar')
  return (
    // Nothing here switches pointer events back on: an open menu turns them off for the page, and a tap on it must not
    // reach these buttons as well
    <div
      role="group"
      aria-label="Search and new note"
      data-page-bar
      className="icons-lg absolute inset-x-0 bottom-0 z-20 mx-auto flex max-w-lg gap-2 px-3 pb-2 duration-150 animate-in fade-in-0"
    >
      <button
        type="button"
        onClick={onSearch}
        aria-label="Search and commands"
        className="page-bar flex h-12 min-w-0 flex-1 items-center gap-2.5 rounded-xl border bg-background dark:bg-popover px-4 text-muted-foreground shadow-md outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
      >
        <Search aria-hidden className="size-5 shrink-0" />
        <span>Search…</span>
      </button>
      <button
        type="button"
        onClick={onNewNote}
        aria-label="New note"
        aria-description={newNoteLabel}
        className="page-bar flex size-12 shrink-0 items-center justify-center rounded-xl border bg-background dark:bg-popover shadow-md outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
      >
        <SquarePen aria-hidden className="size-5" />
      </button>
    </div>
  )
}
