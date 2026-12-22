import { Check, ChevronDown, ChevronRight, ListChecks } from 'lucide-react'
import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { Buddy } from '@/components/Buddy'
import { Button } from '@/components/ui/button'
import { createBoard } from '@/db/boards'
import { createNote } from '@/db/notes'
import { exportBackup } from '@/hooks/useBackupStatus'
import { useFirstSteps } from '@/hooks/useFirstSteps'
import { openBoard, openNote, openSettings } from '@/hooks/useRoute'
import { emitAppEvent } from '@/lib/app-events'
import { hopBuddy } from '@/lib/buddy-play'
import { hideFirstSteps, setFirstStepsCollapsed, type StepId } from '@/lib/first-steps'
import { openGuideNote } from '@/lib/guide'
import { burst } from '@/lib/joy'
import { keyLabel } from '@/lib/keyboard'
import { cn } from '@/lib/utils'
import { LookStep } from './LookStep'

type Steps = ReturnType<typeof useFirstSteps>

/**
 * "First steps" on the Overview: six things to do once (lib/first-steps.ts), each ticking itself off when done. One
 * step is open at a time, with a line on what it is and a button to do it right away. The steps are numbered, a check
 * once done; with the characters on, two buddies sit in the heading and hop when a step gets done.
 */
export function FirstSteps() {
  const state = useFirstSteps()
  if (state.hidden) return null
  return (
    <section aria-label="First steps" className="mt-4 overflow-hidden rounded-xl border bg-card shadow-xs" data-first-steps>
      <Header state={state} collapsible />
      {!state.collapsed && <Body state={state} />}
    </section>
  )
}

/** The same list for the pill's popover: always open, no folding */
export function FirstStepsPanel({ state }: { state: Steps }) {
  return (
    <div data-first-steps="panel">
      <Header state={state} />
      <Body state={state} />
    </div>
  )
}

function Header({ state, collapsible = false }: { state: Steps; collapsible?: boolean }) {
  const { steps, doneCount, allDone, collapsed } = state
  const inner = (
    <>
      <span aria-hidden className="flex size-8 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground characters:hidden">
        <ListChecks className="size-4" />
      </span>
      <span aria-hidden className="hidden shrink-0 items-end characters:flex" data-first-steps-buddies>
        <Buddy shape="dot" color="sky" face={allDone ? 'glad' : 'happy'} className="size-7" />
        <Buddy shape="bloom" color="mint" face={allDone ? 'glad' : 'wink'} className="-ml-1 size-5.5 -rotate-6" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-medium">{allDone ? 'All set!' : 'First steps'}</span>
        <span className="block text-xs text-muted-foreground">
          {allDone ? 'You know your way around Lodoc' : `${doneCount} of ${steps.length} done`}
        </span>
      </span>
      <span aria-hidden className="flex shrink-0 gap-0.5" data-progress>
        {steps.map((s) => (
          <span key={s.id} className={cn('h-1.5 w-3 rounded-full transition-colors', s.done ? 'bg-foreground branded:bg-brand' : 'bg-muted')} />
        ))}
      </span>
    </>
  )
  if (!collapsible) return <div className="flex items-center gap-3 border-b px-4 py-3">{inner}</div>
  return (
    <button
      type="button"
      aria-expanded={!collapsed}
      onClick={() => setFirstStepsCollapsed(!collapsed)}
      className={cn('flex w-full items-center gap-3 px-4 py-3 text-left outline-none hover:bg-accent/40 focus-visible:bg-accent/60', !collapsed && 'border-b')}
    >
      {inner}
      <ChevronDown aria-hidden className={cn('size-4 shrink-0 text-muted-foreground transition-transform', collapsed && '-rotate-90')} />
    </button>
  )
}

function Body({ state }: { state: Steps }) {
  const { steps, allDone } = state
  const [open, setOpen] = useState<StepId | null>(() => steps.find((s) => !s.done)?.id ?? null)
  const rootRef = useRef<HTMLDivElement>(null)

  // A step that gets done while you watch: the buddies in the heading hop; all of them done, a few sparks
  const doneIds = steps.filter((s) => s.done).map((s) => s.id).join()
  const seen = useRef(doneIds)
  useEffect(() => {
    const added = doneIds.split(',').some((id) => id && !seen.current.split(',').includes(id))
    seen.current = doneIds
    if (!added) return
    const buddies = rootRef.current?.closest('[data-first-steps]')?.querySelectorAll<SVGSVGElement>('[data-first-steps-buddies] svg.buddy')
    buddies?.forEach((buddy, i) => hopBuddy(buddy, i * 70))
  }, [doneIds])
  const wasAllDone = useRef(allDone)
  useEffect(() => {
    if (allDone && !wasAllDone.current && rootRef.current) {
      const box = rootRef.current.getBoundingClientRect()
      burst(box.left + 40, box.top + 20, 9)
    }
    wasAllDone.current = allDone
  }, [allDone])

  if (allDone) {
    return (
      // Where the text would get narrower than 16rem (phones, the pill's popover), the buttons go below it
      <div ref={rootRef} className="flex flex-wrap items-center gap-3 px-4 py-3">
        <p className="min-w-0 flex-[1_1_16rem] text-sm text-muted-foreground">
          That's the basics. The guide has more, and every setting is a search away.
        </p>
        <div className="ml-auto flex gap-2">
          <Button size="sm" variant="ghost" onClick={async () => openNote(await openGuideNote())}>
            Read the guide
          </Button>
          <Button size="sm" onClick={hideFirstSteps}>
            Done
          </Button>
        </div>
      </div>
    )
  }

  return (
    <div ref={rootRef}>
      <ol className="divide-y">
        {steps.map((step, i) => (
          <StepRow key={step.id} step={step} number={i + 1} open={open === step.id} onToggle={() => setOpen(open === step.id ? null : step.id)} />
        ))}
      </ol>
      <div className="flex items-center justify-between gap-2 border-t px-2 py-1.5">
        <Button size="sm" variant="ghost" className="text-muted-foreground" onClick={async () => openNote(await openGuideNote())}>
          Read the guide
        </Button>
        <Button size="sm" variant="ghost" className="text-muted-foreground" onClick={hideFirstSteps}>
          Hide
        </Button>
      </div>
    </div>
  )
}

function StepRow({ step, number, open, onToggle }: { step: Steps['steps'][number]; number: number; open: boolean; onToggle: () => void }) {
  const panel = useId()
  return (
    <li data-step={step.id} data-done={step.done || undefined}>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panel}
        onClick={onToggle}
        className="flex w-full items-center gap-3 px-4 py-2.5 text-left outline-none hover:bg-accent/40 focus-visible:bg-accent/60"
      >
        {/* Its number, a check once done: a checklist, in every style */}
        <span
          aria-hidden
          className={cn(
            'flex size-6 shrink-0 items-center justify-center rounded-full border text-xs tabular-nums transition-colors',
            step.done
              ? 'border-foreground bg-foreground text-background branded:border-brand branded:bg-brand branded:text-primary-foreground'
              : 'border-control-border text-muted-foreground',
          )}
        >
          {step.done ? <Check className="size-3.5" strokeWidth={3} /> : number}
        </span>
        <span className={cn('min-w-0 flex-1 text-sm', step.done ? 'text-muted-foreground line-through decoration-muted-foreground/50' : 'font-medium')}>
          {step.title}
          <span className="sr-only">{step.done ? ', done' : ''}</span>
        </span>
        <ChevronRight aria-hidden className={cn('size-4 shrink-0 text-muted-foreground transition-transform', open && 'rotate-90')} />
      </button>
      {open && (
        <div id={panel} className="px-4 pt-0.5 pb-3.5 pl-[3.25rem] max-sm:pl-4">
          <StepContent id={step.id} />
        </div>
      )}
    </li>
  )
}

function Line({ children }: { children: ReactNode }) {
  return <p className="mb-2.5 text-sm text-muted-foreground">{children}</p>
}

const Key = ({ children }: { children: ReactNode }) => <kbd className="rounded border bg-muted px-1 font-sans text-xs text-foreground">{children}</kbd>

function StepContent({ id }: { id: StepId }) {
  switch (id) {
    case 'write':
      return (
        <>
          <Line>Give it a title and just type. Everything is saved as you go, right here in this browser.</Line>
          <Button size="sm" onClick={async () => openNote(await createNote())}>
            New note
          </Button>
        </>
      )
    case 'shape':
      return (
        <>
          <Line>
            Type <Key>/</Key> at the start of a line for headings, lists, checklists, tables and images. Markdown works too:{' '}
            <Key>#</Key> for a heading, <Key>-</Key> for a list, <Key>[]</Key> for a checklist.
          </Line>
          <Button size="sm" onClick={async () => openNote(await createNote())}>
            Try it in a new note
          </Button>
        </>
      )
    case 'look':
      return <LookStep />
    case 'find':
      return (
        <>
          <Line>
            One box searches every note by title and text, and runs any command, even a single setting like "dark" or
            "serif".{' '}
            <span className="pointer-coarse:hidden">
              Press <Key>{keyLabel('Ctrl')}</Key> <Key>K</Key> anywhere.
            </span>
            <span className="hidden pointer-coarse:inline">It's the magnifier at the <span className="wide:hidden">bottom</span><span className="hidden wide:inline">top</span>.</span>
          </Line>
          <Button size="sm" onClick={() => emitAppEvent('open-palette')}>
            Open search
          </Button>
        </>
      )
    case 'board':
      return (
        <>
          <Line>An endless canvas: put notes side by side as cards, add text and images, and draw arrows between them.</Line>
          <Button size="sm" onClick={async () => openBoard(await createBoard())}>
            New board
          </Button>
        </>
      )
    case 'backup':
      return (
        <>
          <Line>Your notes live only in this browser. A backup file keeps a copy you can bring back on any device.</Line>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={() => void exportBackup()}>
              Download a backup
            </Button>
            <Button size="sm" variant="ghost" onClick={() => openSettings('backup')}>
              Automatic backups <ChevronRight />
            </Button>
          </div>
        </>
      )
  }
}
