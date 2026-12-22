import { ArrowUpRight, BookOpen, BookText, Info, ListChecks, Lock, Scale, Sparkles } from 'lucide-react'
import type { ReactNode } from 'react'
import { SettingRow, SettingsPanel } from '@/components/settings/controls'
import { useStorageUsed } from '@/components/settings/useStorageUsed'
import { Button } from '@/components/ui/button'
import { openNote } from '@/hooks/useRoute'
import { formatDate } from '@/lib/format'
import { openGuideNote } from '@/lib/guide'
import { showFirstSteps } from '@/lib/first-steps'

const release = __LODOC_RELEASE__

/**
 * Settings › About Lodoc: which version this is, where the notes live, and the website's pages (they sit beside the
 * app, "./docs/", so the links work on lodoc.app and on GitHub Pages alike).
 */
export function AboutSettings() {
  const used = useStorageUsed()
  return (
    <div className="space-y-8">
      <div className="flex items-center gap-4 rounded-[calc(var(--radius)+0.25rem)] border bg-card p-4 shadow-xs" data-setting="version">
        <img src="./favicon.svg" alt="" className="size-12 shrink-0" />
        <div className="min-w-0">
          <p className="font-page text-xl font-bold tracking-tight">Lodoc</p>
          <p className="text-sm text-muted-foreground">
            {release.version ? `Version ${release.version} · ${formatDate(new Date(release.date))}` : 'A development build'}
          </p>
        </div>
        <Button asChild variant="outline" size="sm" className="ml-auto border-control-border max-sm:hidden">
          <a href="./changelog/">
            <Sparkles /> What's new
          </a>
        </Button>
      </div>

      <SettingsPanel title="Your notes">
        <SettingRow
          label="Stored on this device"
          hint={`In this browser${used ? `, using ${used}` : ''}. No account, and nothing is sent anywhere unless you set up sync with your own server.`}
        >
          <Lock aria-hidden className="size-(--icon) shrink-0 text-muted-foreground" />
        </SettingRow>
      </SettingsPanel>

      <SettingsPanel title="Help and more">
        <LinkRow href="./changelog/" icon={<Sparkles />} label="What's new" hint="Every release, newest first" />
        <LinkRow href="./docs/" icon={<BookText />} label="Docs" hint="How everything in Lodoc works" />
        <button
          type="button"
          onClick={async () => openNote(await openGuideNote())}
          className="flex w-full items-center gap-3 px-4 py-3 roomy:px-5 text-left outline-none hover:bg-accent/60 focus-visible:bg-accent"
        >
          <RowIcon>
            <BookOpen />
          </RowIcon>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-medium roomy:text-[0.9375rem]">Getting started guide</span>
            <span className="block text-xs text-muted-foreground roomy:text-[0.8125rem]">A note that shows you around, inside Lodoc</span>
          </span>
        </button>
        <button
          type="button"
          onClick={() => {
            showFirstSteps()
            openNote(null)
          }}
          className="flex w-full items-center gap-3 px-4 py-3 roomy:px-5 text-left outline-none hover:bg-accent/60 focus-visible:bg-accent"
          data-show-first-steps
        >
          <RowIcon>
            <ListChecks />
          </RowIcon>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-medium roomy:text-[0.9375rem]">Show first steps again</span>
            <span className="block text-xs text-muted-foreground roomy:text-[0.8125rem]">Six things to try, on the Overview</span>
          </span>
        </button>
        <LinkRow href="./docs/privacy/" icon={<Lock />} label="Privacy" hint="What Lodoc does and doesn't do with your data" />
        <LinkRow href="./about/" icon={<Info />} label="About Lodoc" hint="A short page on what Lodoc is, to show others" />
        {__LODOC_IMPRINT__ && <LinkRow href="./impressum/" icon={<Scale />} label="Impressum" hint="Who is responsible for Lodoc" />}
      </SettingsPanel>
    </div>
  )
}

function RowIcon({ children }: { children: ReactNode }) {
  return <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground [&_svg]:size-4">{children}</span>
}

function LinkRow({ href, icon, label, hint }: { href: string; icon: ReactNode; label: string; hint: string }) {
  return (
    <a href={href} className="group flex items-center gap-3 px-4 py-3 roomy:px-5 outline-none hover:bg-accent/60 focus-visible:bg-accent">
      <RowIcon>{icon}</RowIcon>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium roomy:text-[0.9375rem]">{label}</span>
        <span className="block text-xs text-muted-foreground roomy:text-[0.8125rem]">{hint}</span>
      </span>
      <ArrowUpRight aria-hidden className="size-4 shrink-0 text-muted-foreground group-hover:text-foreground" />
    </a>
  )
}
