import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { useSectionAll } from '@/hooks/useSectionOpen'
import { reducedMotion } from '@/lib/joy'
import { cn } from '@/lib/utils'

/**
 * The cards of a section of the overview. On phones they are one row to swipe through, the next card peeking in, so
 * the sections below stay close; the arrows do the same without a swipe, and View all lays the cards out as a grid
 * (remembered per `sectionKey` in this browser). A single card takes the whole width. Wider screens always have the grid.
 */
export function CardRow({ id, title, sectionKey, count, children }: { id: string; title: string; sectionKey: string; count: number; children: ReactNode }) {
  const [all, setAll] = useSectionAll(sectionKey)
  const ref = useRef<HTMLDivElement>(null)
  const [edges, setEdges] = useState({ start: true, end: true })

  const measure = useCallback(() => {
    const row = ref.current
    // As a grid there is nothing to measure; it counts as overflowing, so Show less keeps its place (and the
    // focus) until the row is there to be measured
    if (!row) return
    if (all) return setEdges((old) => (old.start && !old.end ? old : { start: true, end: false }))
    const start = row.scrollLeft <= 1
    const end = row.scrollLeft >= row.scrollWidth - row.clientWidth - 1
    setEdges((old) => (old.start === start && old.end === end ? old : { start, end }))
  }, [all])
  // Watching starts with a first measuring, so this is also for more or fewer cards, and the grid instead of the row
  useEffect(() => {
    const row = ref.current
    if (!row || count < 2) return
    const observer = new ResizeObserver(measure)
    observer.observe(row)
    return () => observer.disconnect()
  }, [measure, count])

  /** One card on or back; the row's snapping does the fine placing */
  const step = (direction: 1 | -1) => {
    const row = ref.current
    const card = row?.firstElementChild
    if (!row || !card) return
    const gap = parseFloat(getComputedStyle(row).columnGap) || 0
    row.scrollBy({ left: direction * (card.getBoundingClientRect().width + gap), behavior: reducedMotion() ? 'instant' : 'smooth' })
  }

  const toggleAll = () => {
    setAll(!all)
    // The button was below the whole grid: back to where the section starts
    if (all) requestAnimationFrame(() => ref.current?.closest('section')?.scrollIntoView({ block: 'nearest' }))
  }

  const swipes = !all && count > 1
  const overflows = !edges.start || !edges.end
  return (
    <>
      <div
        ref={ref}
        id={id}
        data-card-row={swipes || undefined}
        onScroll={measure}
        className={cn(
          'grid grid-cols-[repeat(auto-fill,minmax(14rem,1fr))] gap-3 max-sm:gap-2',
          count === 1 && 'max-sm:grid-cols-1',
          all && count > 1 && 'max-sm:grid-cols-2',
          // Out to the edges of the screen, with room for the cards' shadows, which a scrolling box cuts off
          swipes &&
            'max-sm:-mx-4 max-sm:-mt-2 max-sm:-mb-4 max-sm:flex max-sm:snap-x max-sm:snap-mandatory max-sm:scroll-px-4 max-sm:gap-3 max-sm:overflow-x-auto max-sm:overscroll-x-contain max-sm:px-4 max-sm:pt-2 max-sm:pb-6 max-sm:[scrollbar-width:none] max-sm:*:w-[min(14rem,78%)] max-sm:*:shrink-0 max-sm:*:snap-start',
        )}
      >
        {children}
      </div>
      {count > 1 && (all || overflows) && (
        <div className="relative mt-2 flex items-center justify-between gap-2 sm:hidden" data-card-row-controls>
          <Button variant="ghost" size="sm" className="-ml-2.5" onClick={toggleAll}>
            {all ? 'Show less' : 'View all'}
            <span className="sr-only">: {title}</span>
          </Button>
          {!all && (
            <div role="group" aria-label={`Scroll through ${title}`} className="flex gap-1.5">
              <Arrow label="Previous card" disabled={edges.start} onClick={() => step(-1)}>
                <ChevronLeft />
              </Arrow>
              <Arrow label="Next card" disabled={edges.end} onClick={() => step(1)}>
                <ChevronRight />
              </Arrow>
            </div>
          )}
        </div>
      )}
    </>
  )
}

/** At an end of the row it is only marked as disabled: really disabled, it would drop the keyboard's focus */
function Arrow({ label, disabled, onClick, children }: { label: string; disabled: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <Button variant="outline" size="icon" aria-label={label} aria-disabled={disabled || undefined} className="aria-disabled:opacity-40" onClick={disabled ? undefined : onClick}>
      {children}
    </Button>
  )
}
