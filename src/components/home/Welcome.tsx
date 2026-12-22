import { BookOpen, FileText, Image, LayoutDashboard, PenLine, Upload, type LucideIcon } from 'lucide-react'
import { Buddy } from '@/components/Buddy'
import { createNote } from '@/db/notes'
import { useImportFile } from '@/hooks/useImportFile'
import { openNote } from '@/hooks/useRoute'
import { emitAppEvent } from '@/lib/app-events'
import { openGuideNote } from '@/lib/guide'
import { cn } from '@/lib/utils'

/** The overview before there is anything in it: what Lodoc is, and three ways to start. */
export function Welcome() {
  const importFile = useImportFile()
  return (
    <div className="mx-auto flex min-h-full w-full max-w-2xl flex-col justify-center px-6 py-12 narrow:pb-24" data-welcome>
      {/* With the characters on: a few buddies saying hello */}
      <div aria-hidden className="mb-5 hidden items-end gap-1 characters:flex">
        <Buddy playful shape="dot" color="sky" face="happy" className="size-12" />
        <Buddy playful shape="arch" color="butter" face="glad" className="size-10" />
        <Buddy playful shape="bloom" color="mint" face="wink" className="size-9 -rotate-6" />
        <Buddy playful shape="pebble" color="peach" face="oh" className="mb-4 size-7 rotate-12" />
      </div>
      <h1 className="font-page text-4xl font-bold tracking-tight text-balance">Welcome to Lodoc</h1>
      <p className="mt-3 max-w-prose text-muted-foreground">
        Notes
        <InlineIcon icon={FileText} className="bg-sky-soft text-sky" />, boards
        <InlineIcon icon={LayoutDashboard} className="bg-lilac-soft text-lilac" /> and images
        <InlineIcon icon={Image} className="bg-peach-soft text-peach" />, kept right here in this browser. No account needed, and it works offline.{' '}
        <a href="./about/" className="rounded-sm whitespace-nowrap text-foreground underline underline-offset-4 outline-none hover:no-underline focus-visible:ring-2 focus-visible:ring-ring/60">
          What is Lodoc?
        </a>
      </p>
      <div className="mt-8 grid gap-3 sm:grid-cols-3">
        <StartCard
          primary
          icon={PenLine}
          title="Start writing"
          text="A blank note, ready to type"
          onClick={async () => openNote(await createNote())}
        />
        <StartCard
          chip="mint"
          icon={BookOpen}
          title="Take the tour"
          text="A short guide to try things out in"
          onClick={async () => openNote(await openGuideNote())}
        />
        <StartCard chip="sky" icon={Upload} title="Restore a backup" text="Import a Lodoc export (.json)" onClick={importFile.pick} />
      </div>
      <p className="mt-4 text-sm text-muted-foreground">
        Coming from another app?{' '}
        <button
          type="button"
          onClick={() => emitAppEvent('import-markdown-files')}
          className="rounded-sm font-medium text-foreground underline underline-offset-4 outline-none hover:no-underline focus-visible:ring-2 focus-visible:ring-ring/60"
        >
          Import Markdown files
        </button>
      </p>
      <p className="mt-8 text-xs text-muted-foreground">
        <span className="pointer-coarse:hidden">
          <kbd className="font-sans">Ctrl</kbd> + <kbd className="font-sans">Alt</kbd> + <kbd className="font-sans">N</kbd> new
          note · <kbd className="font-sans">Ctrl</kbd> + <kbd className="font-sans">K</kbd> search and commands ·{' '}
        </span>
        Type <kbd className="font-sans">/</kbd> in a note for headings, lists, images and more
      </p>
      {importFile.element}
    </div>
  )
}

/** The chips' fill and icon colour, Friendly only */
const CHIPS = {
  sky: ['friendly:bg-sky-soft', 'friendly:text-sky'],
  mint: ['friendly:bg-mint-soft', 'friendly:text-mint'],
} as const

/** Friendly: a small icon in a soft round chip between words of a sentence (decorative; the words say it all) */
function InlineIcon({ icon: Icon, className }: { icon: LucideIcon; className: string }) {
  return (
    <span aria-hidden className={cn('mr-0.5 ml-1.5 hidden size-6 translate-y-[-1px] items-center justify-center rounded-full align-middle friendly:inline-flex', className)}>
      <Icon className="size-3.5" strokeWidth={2.2} />
    </span>
  )
}

function StartCard({
  icon: Icon,
  title,
  text,
  onClick,
  primary = false,
  chip,
}: {
  /** Friendly: the icon in a soft round chip of this colour */
  chip?: keyof typeof CHIPS
  icon: LucideIcon
  title: string
  text: string
  onClick: () => void
  primary?: boolean
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'flex items-start gap-3 rounded-xl border p-4 text-left outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring/60 sm:flex-col sm:gap-6',
        primary
          ? 'border-primary bg-primary text-primary-foreground hover:bg-primary/90'
          : 'bg-card hover:border-ring/60 hover:bg-accent/40',
      )}
    >
      <span className={cn('shrink-0 friendly:-m-1 friendly:flex friendly:size-9 friendly:items-center friendly:justify-center friendly:rounded-full', chip && CHIPS[chip][0], primary && 'friendly:bg-primary-foreground/15')}>
        <Icon aria-hidden className={cn('mt-0.5 size-5 shrink-0 friendly:mt-0', !primary && 'text-muted-foreground', chip && CHIPS[chip][1])} />
      </span>
      <span>
        <span className="block font-medium">{title}</span>
        <span className={cn('mt-0.5 block text-sm', primary ? 'text-primary-foreground/75' : 'text-muted-foreground')}>
          {text}
        </span>
      </span>
    </button>
  )
}
