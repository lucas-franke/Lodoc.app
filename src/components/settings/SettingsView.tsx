import { ChevronRight } from 'lucide-react'
import { useEffect, useRef, type ComponentType } from 'react'
import { BackLink } from '@/components/BackLink'
import { AboutSettings } from '@/components/settings/AboutSettings'
import { AccessibilitySettings } from '@/components/settings/AccessibilitySettings'
import { AppearanceSettings } from '@/components/settings/AppearanceSettings'
import { BackupSettings } from '@/components/settings/BackupSettings'
import { SECTION_META } from '@/components/settings/section-meta'
import { ShortcutsSettings } from '@/components/settings/ShortcutsSettings'
import { useEscapeToLeave } from '@/hooks/useEscapeToLeave'
import { useKeepPlace } from '@/hooks/useKeepPlace'
import {
  SETTINGS_SECTIONS,
  SHOW_SETTING_EVENT,
  settingsHash,
  takePendingSetting,
  type SettingsSection,
  type SettingsTab,
} from '@/hooks/useRoute'
import { useWideScreen } from '@/hooks/useWideScreen'
import { cn } from '@/lib/utils'

const BODY: Record<SettingsSection, ComponentType> = {
  appearance: AppearanceSettings,
  accessibility: AccessibilitySettings,
  backup: BackupSettings,
  shortcuts: ShortcutsSettings,
  about: AboutSettings,
}

/**
 * Settings, as a page like Activity. On a wide screen the sections are a list beside the page (links, so Back walks
 * through them) and Appearance is open at #/settings; on a phone #/settings is the list itself, and a section opens
 * under "← Settings". The app around it shows each change at once; "Back to …" (or Escape) returns to where you came from.
 */
export function SettingsView({ tab }: { tab: SettingsTab }) {
  const wide = useWideScreen()
  useEscapeToLeave('settings')

  // On a phone the list is the first page; Escape and the back link of a section go there first
  const showList = tab === 'index' && !wide
  const section: SettingsSection | null = tab === 'index' ? (wide ? 'appearance' : null) : tab

  return (
    <div className={cn('mx-auto w-full px-6 pt-12 pb-24 max-sm:pt-6 sm:px-12', wide ? 'max-w-5xl' : 'max-w-2xl')}>
      {showList ? (
        <>
          <BackLink section="settings" />
          <h1 className="font-page text-4xl font-bold tracking-tight max-sm:text-3xl">Settings</h1>
          <SectionList className="mt-6" />
        </>
      ) : wide ? (
        // The section list beside the page only where the page itself has room for both (a container query: the
        // sidebar may take much of the window); otherwise the sections are a row of links above the page
        <div className="@container">
          <BackLink section="settings" />
          <div className="@3xl:grid @3xl:grid-cols-[12rem_minmax(0,1fr)] @3xl:gap-x-10">
            <aside className="sticky top-12 hidden self-start @3xl:block">
              <h1 className="mb-4 px-0.5 font-page text-2xl font-bold tracking-tight">Settings</h1>
              <SectionNav current={section!} />
            </aside>
            <div className="min-w-0">
              <SectionTabs current={section!} />
              <SectionPage section={section!} />
            </div>
          </div>
        </div>
      ) : (
        <>
          {/* Escape takes this link too (data-back-link): from a section back to the list, then out */}
          <a
            href={settingsHash()}
            data-back-link
            aria-keyshortcuts="Escape"
            className="-ml-2 mb-4 inline-flex h-8 items-center gap-1.5 rounded-md px-2 text-sm text-muted-foreground outline-none hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60"
          >
            <ChevronRight aria-hidden className="size-(--icon) rotate-180" />
            Settings
          </a>
          <SectionPage section={section!} />
        </>
      )}
    </div>
  )
}

/** The sections beside the page: a column of links, the open one marked */
function SectionNav({ current }: { current: SettingsSection }) {
  return (
    <nav aria-label="Settings sections" data-focus-inset>
      <ul className="space-y-0.5">
        {SETTINGS_SECTIONS.map((id) => {
          const { title, icon: Icon } = SECTION_META[id]
          return (
            // About is set apart from the settings above it
            <li key={id} className={cn(id === 'about' && 'mt-3 border-t pt-3')}>
              <a
                href={settingsHash(id)}
                aria-current={id === current ? 'page' : undefined}
                className={cn(
                  'settings-nav-link flex h-9 items-center gap-2.5 rounded-md px-2.5 text-sm text-muted-foreground outline-none hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60',
                  // A fill from the text color, so it shows on every tint and gradient
                  id === current &&
                    'settings-nav-current bg-foreground/8 font-medium text-foreground hover:bg-foreground/8 friendly:bg-brand-container friendly:text-on-brand-container friendly:hover:bg-brand-container',
                )}
              >
                <Icon aria-hidden className="size-(--icon) shrink-0" />
                <span className="truncate">{title}</span>
              </a>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}

/** The sections as a row of links above the page, where there is no room for the list beside it */
function SectionTabs({ current }: { current: SettingsSection }) {
  return (
    <nav aria-label="Settings sections" data-focus-inset className="-mx-1 mb-8 @3xl:hidden">
      <ul className="flex gap-1 overflow-x-auto px-1 py-1 [scrollbar-width:none]">
        {SETTINGS_SECTIONS.map((id) => {
          const { title, icon: Icon } = SECTION_META[id]
          return (
            <li key={id} className="shrink-0">
              <a
                href={settingsHash(id)}
                aria-current={id === current ? 'page' : undefined}
                className={cn(
                  'flex h-8 items-center gap-1.5 rounded-full px-3 text-sm whitespace-nowrap text-muted-foreground outline-none hover:bg-foreground/8 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60',
                  id === current &&
                    'settings-tab-current bg-foreground font-medium text-background hover:bg-foreground hover:text-background friendly:bg-brand friendly:text-primary-foreground friendly:hover:bg-brand friendly:hover:text-primary-foreground',
                )}
              >
                <Icon aria-hidden className="size-(--icon-sm) shrink-0" />
                {title}
              </a>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}

/** The sections as a list of large rows with a line on each, for a phone */
function SectionList({ className }: { className?: string }) {
  return (
    <nav aria-label="Settings sections" className={className}>
      <ul className="divide-y overflow-hidden rounded-[calc(var(--radius)+0.25rem)] border bg-card shadow-xs">
        {SETTINGS_SECTIONS.map((id) => {
          const { title, description, icon: Icon } = SECTION_META[id]
          return (
            <li key={id}>
              <a href={settingsHash(id)} className="flex min-h-16 items-center gap-3 px-4 py-3 outline-none hover:bg-accent/60 focus-visible:bg-accent">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                  <Icon aria-hidden className="size-(--icon)" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium">{title}</span>
                  <span className="block text-xs text-muted-foreground">{description}</span>
                </span>
                <ChevronRight aria-hidden className="size-4 shrink-0 text-muted-foreground" />
              </a>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}

/** One section: its heading and line, then its panels; scrolls to a setting that search asked for and marks it */
function SectionPage({ section }: { section: SettingsSection }) {
  const { title, description } = SECTION_META[section]
  const Body = BODY[section]
  const ref = useRef<HTMLDivElement>(null)
  const spacer = useRef<HTMLDivElement>(null)
  // A row that closes at the end of the page doesn't pull the switch away from the pointer
  useKeepPlace(ref, spacer, section)

  useEffect(() => {
    let timer = 0
    const show = () => {
      const key = takePendingSetting()
      const find = (k: string) => ref.current?.querySelector<HTMLElement>(`[data-setting="${k}"]`)
      // A setting of an own theme while a ready-made one is on: the row where own themes are made and chosen
      const row = key ? (find(key) ?? find('ownThemes')) : null
      if (!row) return
      row.scrollIntoView({ block: 'center' })
      row.dataset.found = 'true'
      window.clearTimeout(timer)
      timer = window.setTimeout(() => delete row.dataset.found, 1800)
    }
    // After the section has drawn its rows; and again when search asks for another setting in this section
    const frame = requestAnimationFrame(show)
    window.addEventListener(SHOW_SETTING_EVENT, show)
    return () => {
      cancelAnimationFrame(frame)
      window.clearTimeout(timer)
      window.removeEventListener(SHOW_SETTING_EVENT, show)
    }
  }, [section])

  return (
    <>
      <div ref={ref} className="min-w-0 max-w-2xl">
        <header className="mb-6">
          <h2 className="font-page text-3xl font-bold tracking-tight max-sm:text-2xl">{title}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{description}</p>
        </header>
        <Body />
      </div>
      <div ref={spacer} aria-hidden />
    </>
  )
}
