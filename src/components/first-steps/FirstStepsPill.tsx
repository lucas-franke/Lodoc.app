import { ListChecks, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Buddy } from '@/components/Buddy'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { useFirstSteps } from '@/hooks/useFirstSteps'
import { closeFirstStepsPill } from '@/lib/first-steps'
import { isTouchScreen } from '@/lib/keyboard'
import { FirstStepsPanel } from './FirstSteps'

/**
 * The first steps, small, at the bottom of notes and folders: for whoever came straight into a note (the About page's
 * note card) and hasn't seen the Overview yet. Opens the list in a popover; × closes only the pill, the card on the
 * Overview stays. On touch screens it steps aside while you type, where the format bar is.
 */
export function FirstStepsPill() {
  const state = useFirstSteps()
  const [open, setOpen] = useState(false)
  const typing = useTypingOnTouch()
  if (state.hidden || state.pillClosed || state.allDone || (typing && !open)) return null
  return (
    <div className="pointer-events-none absolute bottom-4 left-4 z-20 max-sm:bottom-3 max-sm:left-3" data-first-steps-pill>
      <div className="pointer-events-auto flex items-center rounded-full border bg-card/95 shadow-md backdrop-blur-sm">
        <Popover open={open} onOpenChange={setOpen}>
          <PopoverTrigger asChild>
            <button
              type="button"
              className="flex h-9 items-center gap-2 rounded-full pr-2 pl-2.5 text-sm outline-none hover:bg-accent/50 focus-visible:ring-2 focus-visible:ring-ring/60"
            >
              <ListChecks aria-hidden className="size-4 text-muted-foreground characters:hidden" />
              <span aria-hidden className="hidden items-end characters:flex">
                <Buddy shape="dot" color="sky" className="size-5" />
                <Buddy shape="bloom" color="mint" face="wink" className="-ml-1 size-4 -rotate-6" />
              </span>
              <span className="font-medium">First steps</span>
              <span className="text-xs text-muted-foreground tabular-nums">
                {state.doneCount}/{state.steps.length}
                <span className="sr-only"> done</span>
              </span>
            </button>
          </PopoverTrigger>
          <PopoverContent side="top" align="start" className="w-[23rem] max-w-[calc(100vw-1.5rem)]">
            <FirstStepsPanel state={state} />
          </PopoverContent>
        </Popover>
        <button
          type="button"
          aria-label="Close first steps here (they stay on the Overview)"
          onClick={closeFirstStepsPill}
          className="mr-1 flex size-7 items-center justify-center rounded-full text-muted-foreground outline-none hover:bg-accent/60 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60"
        >
          <X className="size-3.5" />
        </button>
      </div>
    </div>
  )
}

/** On a touch screen: whether a text field or the editor has focus (the on-screen keyboard and format bar are up) */
function useTypingOnTouch() {
  const [typing, setTyping] = useState(false)
  useEffect(() => {
    if (!isTouchScreen()) return
    const update = () => {
      const el = document.activeElement as HTMLElement | null
      setTyping(!!el && (el.isContentEditable || /^(INPUT|TEXTAREA)$/.test(el.tagName)) && !el.closest('[data-slot="popover-content"]'))
    }
    // After focus has moved on (focusout comes before the new element has it)
    const later = () => window.setTimeout(update, 0)
    document.addEventListener('focusin', update)
    document.addEventListener('focusout', later)
    return () => {
      document.removeEventListener('focusin', update)
      document.removeEventListener('focusout', later)
    }
  }, [])
  return typing
}
