import { EmptyArt } from '@/components/EmptyArt'
import { isTouchScreen } from '@/lib/keyboard'

/** Shown in the middle of a board with nothing on it yet */
export function BoardEmptyHint() {
  return (
    <div
      data-testid="board-empty-hint"
      data-canvas-anchored
      className="pointer-events-none absolute top-1/2 left-1/2 z-10 w-72 -translate-x-1/2 -translate-y-1/2 text-center"
    >
      <EmptyArt kind="board" className="mx-auto mb-2" />
      <p className="text-sm text-muted-foreground">This board is empty.</p>
      <p className="text-xs text-muted-foreground">
        Add something with the tools below, or drag a note here from the sidebar.{' '}
        {isTouchScreen() ? 'Press and hold the board for more.' : 'Right-click the board for more.'}
      </p>
    </div>
  )
}
