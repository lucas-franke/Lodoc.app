import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useEffect, useRef, type ComponentType, type MouseEvent } from 'react'
import { AboutSettings } from '@/components/settings/AboutSettings'
import { AccessibilitySettings } from '@/components/settings/AccessibilitySettings'
import { AppearanceSettings } from '@/components/settings/AppearanceSettings'
import { BackupSettings } from '@/components/settings/BackupSettings'
import { EditorSettings } from '@/components/settings/EditorSettings'
import { showOwnGroup } from '@/components/settings/own-group'
import { SECTION_META } from '@/components/settings/section-meta'
import { ShortcutsSettings } from '@/components/settings/ShortcutsSettings'
import { DialogTitle } from '@/components/ui/dialog'
import { useKeepPlace } from '@/hooks/useKeepPlace'
import {
  backToSections,
  openSettings,
  SETTINGS_SECTIONS,
  SHOW_SETTING_EVENT,
  settingsHash,
  takePendingSetting,
  type SettingsSection,
  type SettingsTab,
} from '@/hooks/useRoute'
import { useWideScreen } from '@/hooks/useWideScreen'
import { SETTINGS_INDEX } from '@/lib/settings-index'
import { cn } from '@/lib/utils'

const BODY: Record<SettingsSection, ComponentType> = {
  appearance: AppearanceSettings,
  editor: EditorSettings,
  accessibility: AccessibilitySettings,
  backup: BackupSettings,
  shortcuts: ShortcutsSettings,
  about: AboutSettings,
}

/**
 * What the Settings window shows (SettingsDialog). On a wide screen the sections are a list beside the open one, and
 * #/settings opens Appearance; going from one to another is no step in the history, so Back closes Settings. On a phone
 * #/settings is the list itself and a section is a step further, so Back goes to the list first.
 */
export function SettingsView({ tab }: { tab: SettingsTab }) {
  const wide = useWideScreen()
  const section: SettingsSection | null = tab === 'index' ? (wide ? 'appearance' : null) : tab

  if (wide)
    return (
      <div data-settings-roomy className="flex h-full">
        <aside className="flex w-52 shrink-0 lg:w-60 flex-col overflow-y-auto border-r p-3 pt-5">
          <DialogTitle className="mb-4 px-2.5 font-page text-xl leading-tight font-bold tracking-tight">Settings</DialogTitle>
          <SectionNav current={section!} />
        </aside>
        {/* Each section starts at its top */}
        <div key={section} data-settings-scroll className="relative min-w-0 flex-1 overflow-y-auto px-8 pt-8 pb-12">
          {/* In an enlarged window the rows don't get wider than they are easy to read across */}
          <div className="mx-auto max-w-5xl">
            <SectionPage section={section!} tab={tab} wide />
          </div>
        </div>
      </div>
    )

  return (
    <div className="flex h-full flex-col">
      {/* Room for the window's close button on the right */}
      <div className="flex h-12 shrink-0 items-center gap-1 border-b pr-12 pl-2">
        {section && (
          <a
            href={settingsHash()}
            onClick={(e) => {
              // Back to the list the way the phone's own Back goes there
              e.preventDefault()
              backToSections()
            }}
            aria-label="All settings"
            className="flex size-9 shrink-0 items-center justify-center rounded-md text-muted-foreground outline-none hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60"
          >
            <ChevronLeft aria-hidden className="size-5" />
          </a>
        )}
        <DialogTitle className={cn('truncate text-base font-semibold', !section && 'px-2')}>{section ? SECTION_META[section].title : 'Settings'}</DialogTitle>
      </div>
      <div key={section} data-settings-scroll className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-10">
        {section ? <SectionPage section={section} tab={tab} wide={false} /> : <SectionList className="mt-4" />}
      </div>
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
                onClick={(e) => switchTo(e, id)}
                aria-current={id === current ? 'page' : undefined}
                className={cn(
                  'settings-nav-link flex h-10 items-center gap-2.5 rounded-md px-2.5 text-sm text-muted-foreground outline-none hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60',
                  // A fill from the text color, so it shows on every tint and gradient
                  id === current &&
                    'settings-nav-current bg-foreground/8 font-medium text-foreground hover:bg-foreground/8 branded:bg-brand-container branded:text-on-brand-container branded:hover:bg-brand-container',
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

/** Another section in the same step of the history; with Ctrl or the middle button the link opens a tab as usual */
function switchTo(e: MouseEvent, id: SettingsSection) {
  if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return
  e.preventDefault()
  openSettings(id)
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

/**
 * One section: its heading and line (on a phone the bar above has the name), then its panels.
 * Scrolls to a setting that search asked for and marks it.
 */
function SectionPage({ section, tab, wide }: { section: SettingsSection; tab: SettingsTab; wide: boolean }) {
  const { title, description } = SECTION_META[section]
  const Body = BODY[section]
  const ref = useRef<HTMLDivElement>(null)
  const spacer = useRef<HTMLDivElement>(null)
  // A row that closes at the end of the page doesn't pull the switch away from the pointer
  const keepPlaceHere = useKeepPlace(ref, spacer, section)

  useEffect(() => {
    let timer = 0
    let frame = 0
    const show = () => {
      const key = takePendingSetting()
      if (!key) return
      const group = SETTINGS_INDEX.find((s) => s.key === key)?.group
      if (group) showOwnGroup(group)
      // Once the group has drawn its rows
      frame = requestAnimationFrame(() => mark(key))
    }
    const mark = (key: string) => {
      const find = (k: string) => ref.current?.querySelector<HTMLElement>(`[data-setting="${k}"]`)
      // Not there now: another setting of its group decides that (no texture, no strength). While a ready-made theme is
      // on, there is no group either: the row where own themes are made and chosen
      const row = find(key) ?? ref.current?.querySelector<HTMLElement>('[data-own-group] [data-setting]') ?? find('ownThemes')
      if (!row) return
      row.scrollIntoView({ block: 'center' })
      keepPlaceHere()
      row.dataset.found = 'true'
      window.clearTimeout(timer)
      timer = window.setTimeout(() => delete row.dataset.found, 1800)
    }
    // After the section has drawn its rows; and again when search asks for another setting in this section
    frame = requestAnimationFrame(show)
    window.addEventListener(SHOW_SETTING_EVENT, show)
    return () => {
      cancelAnimationFrame(frame)
      window.clearTimeout(timer)
      window.removeEventListener(SHOW_SETTING_EVENT, show)
    }
    // tab as well: search goes from #/settings to #/settings/appearance, which is the same section on a wide screen
  }, [section, tab, keepPlaceHere])

  return (
    <>
      {wide && (
        <header className="mb-6 pr-16">
          <h2 className="font-page text-3xl font-bold tracking-tight">{title}</h2>
          <p className="mt-1 text-[0.9375rem] text-muted-foreground">{description}</p>
        </header>
      )}
      <div className={cn(!wide && 'pt-4')}>
        <div ref={ref}>
          <Body />
        </div>
        <div ref={spacer} aria-hidden />
      </div>
    </>
  )
}
