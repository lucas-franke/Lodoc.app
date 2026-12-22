import { useSyncExternalStore } from 'react'
import { THEME_HASH } from '@/lib/theme-hash'

/** The current view lives in the URL hash (#/note/<id>, #/folder/<id> or #/board/<id>) so reloads stay put. */
export type RouteType = 'note' | 'folder' | 'board'
export type Route = { type: RouteType; id: string } | null

function subscribe(callback: () => void) {
  window.addEventListener('hashchange', callback)
  return () => window.removeEventListener('hashchange', callback)
}

// useSyncExternalStore needs a stable snapshot, so cache by hash string
let cachedHash: string | null = null
let cachedRoute: Route = null

function getRoute(): Route {
  const hash = window.location.hash
  if (hash !== cachedHash) {
    cachedHash = hash
    const match = /^#\/(note|folder|board)\/(.+)$/.exec(hash)
    cachedRoute = match ? { type: match[1] as RouteType, id: decodeURIComponent(match[2]) } : null
  }
  return cachedRoute
}

export function useRoute(): Route {
  return useSyncExternalStore(subscribe, getRoute)
}

/** The filters of the Activity page; "trash" holds the deleted items */
export type ActivityTab = 'all' | 'changes' | 'messages' | 'trash'

/** #/activity, #/activity/<tab>, and the old #/trash (bookmarks, history) for the deleted items */
const activityTabOfHash = (): ActivityTab | null => {
  const hash = window.location.hash
  // Older links: the Trash page, and the tab's former name
  if (hash === '#/trash' || hash === '#/activity/deleted') return 'trash'
  const m = /^#\/activity(?:\/(changes|messages|trash))?$/.exec(hash)
  return m ? ((m[1] as ActivityTab | undefined) ?? 'all') : null
}

/** The Activity tab shown, or null on other pages */
export function useActivityTab(): ActivityTab | null {
  return useSyncExternalStore(subscribe, activityTabOfHash)
}

export const activityHash = (tab: ActivityTab = 'all') => (tab === 'all' ? '#/activity' : `#/activity/${tab}`)

/** The sections of the Settings page, in the order of its section list (components/settings/sections.ts) */
export const SETTINGS_SECTIONS = ['appearance', 'accessibility', 'backup', 'shortcuts', 'about'] as const
export type SettingsSection = (typeof SETTINGS_SECTIONS)[number]
/** The section shown at #/settings, or 'index' for the list of sections there on phones */
export type SettingsTab = SettingsSection | 'index'

const SETTINGS_RE = new RegExp(`^#\\/settings(?:\\/(${SETTINGS_SECTIONS.join('|')}))?$`)

/** #/settings (the list on phones, Appearance beside it on wider screens) and #/settings/<section> */
const settingsTabOfHash = (): SettingsTab | null => {
  // Pages was a section of its own until it joined Appearance
  if (window.location.hash === '#/settings/pages') return 'appearance'
  // Sync was a section of its own until it joined Backup
  if (window.location.hash === '#/settings/sync') return 'backup'
  const m = SETTINGS_RE.exec(window.location.hash)
  return m ? ((m[1] as SettingsSection | undefined) ?? 'index') : null
}

/** The Settings section shown ('index' for plain #/settings), or null on other pages */
export function useSettingsTab(): SettingsTab | null {
  return useSyncExternalStore(subscribe, settingsTabOfHash)
}

export const settingsHash = (section?: SettingsSection) => (section ? `#/settings/${section}` : '#/settings')

// The setting to scroll to and mark once its section is shown (from search); read once by the section
let pendingSetting: string | null = null
/** Sent when search asks for a setting in the section that is already open */
export const SHOW_SETTING_EVENT = 'lodoc:show-setting'

/** Opens Settings: its first page, a section, or a section scrolled to one setting (data-setting="<key>") */
export function openSettings(section?: SettingsSection, setting?: string) {
  pendingSetting = setting ?? null
  const hash = settingsHash(section)
  // Already there: no hashchange, so tell the open page directly
  if (window.location.hash === hash) window.dispatchEvent(new Event(SHOW_SETTING_EVENT))
  else window.location.hash = hash
}

/** The setting that search asked to show, handed out once */
export function takePendingSetting(): string | null {
  const key = pendingSetting
  pendingSetting = null
  return key
}

/** The pages you step into and back out of (their "Back to …" link and Escape) */
export type ReturnSection = 'settings' | 'activity'

const sectionOf = (hash: string): ReturnSection | null =>
  hash.startsWith('#/settings') ? 'settings' : hash.startsWith('#/activity') || hash === '#/trash' ? 'activity' : null

// Where each was opened from; moving between its tabs keeps it. The overview ('') after a reload on the page.
const returnTo: Record<ReturnSection, string> = { settings: '', activity: '' }
window.addEventListener('hashchange', (e) => {
  const from = new URL(e.oldURL).hash
  const to = sectionOf(window.location.hash)
  const fromSection = sectionOf(from)
  // Going back to a page from the one it led to (Settings → Activity → back) keeps where that page leads, so
  // the two don't send you back and forth between each other
  const goingBack = fromSection !== null && sectionOf(returnTo[fromSection]) === to
  // Not back to a shared theme's link: its dialog has been answered
  if (to && fromSection !== to && !goingBack) returnTo[to] = from.startsWith(THEME_HASH) ? '' : from
  if (window.location.hash.startsWith(THEME_HASH) && !from.startsWith(THEME_HASH)) beforeTheme = from
})

// The page a shared theme's link was opened over; the overview when Lodoc was opened with it
let beforeTheme = ''
const themeCodeOfHash = () => (window.location.hash.startsWith(THEME_HASH) ? window.location.hash.slice(THEME_HASH.length) : null)
/** The code of the shared theme in the address (#/theme/<code>, lib/theme-link.ts), or null */
export function useThemeRoute(): string | null {
  return useSyncExternalStore(subscribe, themeCodeOfHash)
}
/** Away from a shared theme's link, which leaves the history too, so Back doesn't ask again */
export function leaveSharedTheme(hash = beforeTheme) {
  window.location.replace(hash || '#/')
}

/** The page (its hash) that Settings or Activity was opened from */
export function useReturnTo(section: ReturnSection): string {
  return useSyncExternalStore(subscribe, () => returnTo[section])
}

/** Back to the page Settings or Activity was opened from */
export function leavePage(section: ReturnSection) {
  window.location.hash = returnTo[section]
}

/** The tag whose notes are shown (#/tag/<name>), or null */
const tagOfHash = () => {
  const m = /^#\/tag\/(.+)$/.exec(window.location.hash)
  return m ? decodeURIComponent(m[1]) : null
}
export function useTagRoute(): string | null {
  return useSyncExternalStore(subscribe, tagOfHash)
}

/** True on the overview (no page open). */
export function useIsHome(): boolean {
  const route = useRoute()
  const activity = useActivityTab()
  const tag = useTagRoute()
  const settings = useSettingsTab()
  return route === null && activity === null && tag === null && settings === null
}

export function useActiveNoteId(): string | null {
  const route = useRoute()
  return route?.type === 'note' ? route.id : null
}

export function useActiveFolderId(): string | null {
  const route = useRoute()
  return route?.type === 'folder' ? route.id : null
}

export function useActiveBoardId(): string | null {
  const route = useRoute()
  return route?.type === 'board' ? route.id : null
}

export function openNote(id: string | null) {
  window.location.hash = id ? `#/note/${encodeURIComponent(id)}` : ''
}

export function openFolder(id: string) {
  window.location.hash = `#/folder/${encodeURIComponent(id)}`
}

export function openTag(tag: string) {
  window.location.hash = '#/tag/' + encodeURIComponent(tag)
}

export function openActivity(tab: ActivityTab = 'all') {
  window.location.hash = activityHash(tab)
}

export function openBoard(id: string) {
  window.location.hash = `#/board/${encodeURIComponent(id)}`
}
