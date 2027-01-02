import { useSyncExternalStore } from 'react'
import { isSettingsHash, moved, NOTHING_BEHIND, pageAt, type Behind, type SettingsEntry } from '@/lib/page-behind'
import { THEME_HASH } from '@/lib/theme-hash'

/** The current view lives in the URL hash (#/note/<id>, #/folder/<id> or #/board/<id>) so reloads stay put. */
export type RouteType = 'note' | 'folder' | 'board'
export type Route = { type: RouteType; id: string } | null

// Settings and a shared theme's question lie over a page: which one (lib/page-behind.ts). This listener is there before
// any component's, so they all read the new state. The entry of Settings goes into the history as well, so going back
// to it, or reloading, still finds its page.
const savedEntry = () => (history.state as { settings?: SettingsEntry } | null)?.settings ?? null
let behind: Behind = { ...NOTHING_BEHIND, entry: null }
if (isSettingsHash(window.location.hash)) {
  const entry = savedEntry()
  if (entry) behind = { ...behind, settings: entry.from, entry }
}
let closing = false
window.addEventListener('hashchange', (e) => {
  closing = false
  behind = moved(behind, new URL(e.oldURL).hash, window.location.hash, savedEntry())
  if (isSettingsHash(window.location.hash) && !savedEntry()) history.replaceState({ ...history.state, settings: behind.entry }, '')
})

/** The address of the page shown: the current one, or what lies under Settings */
export const pageHash = () => pageAt(window.location.hash, behind)

function subscribe(callback: () => void) {
  window.addEventListener('hashchange', callback)
  return () => window.removeEventListener('hashchange', callback)
}

// useSyncExternalStore needs a stable snapshot, so cache by hash string
let cachedHash: string | null = null
let cachedRoute: Route = null

/** The page shown right now, for code outside of rendering */
export function getRoute(): Route {
  const hash = pageHash()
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
  const hash = pageHash()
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

/** The sections of Settings, in the order of its section list (components/settings/sections.ts) */
export const SETTINGS_SECTIONS = ['appearance', 'editor', 'accessibility', 'backup', 'shortcuts', 'about'] as const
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

/** The Settings section open ('index' for plain #/settings), or null while Settings is closed */
export function useSettingsTab(): SettingsTab | null {
  return useSyncExternalStore(subscribe, settingsTabOfHash)
}

export const settingsHash = (section?: SettingsSection) => (section ? `#/settings/${section}` : '#/settings')

// The setting to scroll to and mark once its section is shown (from search); read once by the section
let pendingSetting: string | null = null
/** Sent when search asks for a setting in the section that is already open */
export const SHOW_SETTING_EVENT = 'lodoc:show-setting'

/**
 * Opens Settings over the page: its first page, a section, or a section scrolled to one setting (data-setting="<key>").
 * From one section to another it stays a single step, so Back closes Settings.
 */
export function openSettings(section?: SettingsSection, setting?: string) {
  pendingSetting = setting ?? null
  const hash = settingsHash(section)
  // Already there: no hashchange, so tell the open page directly
  if (window.location.hash === hash) window.dispatchEvent(new Event(SHOW_SETTING_EVENT))
  else if (isSettingsHash(window.location.hash)) {
    const oldURL = window.location.href
    history.replaceState(history.state, '', hash)
    window.dispatchEvent(new HashChangeEvent('hashchange', { oldURL, newURL: window.location.href }))
  } else window.location.hash = hash
}

/** Closes Settings by going back to the page under it, so Back doesn't open Settings again */
export function closeSettings() {
  if (closing || !isSettingsHash(window.location.hash)) return
  closing = true
  const depth = behind.entry?.depth
  if (depth) history.go(-depth)
  else window.location.hash = behind.settings
}

/** From a section back to the list of them (phones): the step before, if that was the list, so Back doesn't return here */
export function backToSections() {
  if ((behind.entry?.depth ?? 0) > 1) history.back()
  else openSettings()
}

/** The setting that search asked to show, handed out once */
export function takePendingSetting(): string | null {
  const key = pendingSetting
  pendingSetting = null
  return key
}

const themeCodeOfHash = () => (window.location.hash.startsWith(THEME_HASH) ? window.location.hash.slice(THEME_HASH.length) : null)
/** The code of the shared theme in the address (#/theme/<code>, lib/theme-link.ts), or null */
export function useThemeRoute(): string | null {
  return useSyncExternalStore(subscribe, themeCodeOfHash)
}
/** Away from a shared theme's link, which leaves the history too, so Back doesn't ask again */
export function leaveSharedTheme(hash = behind.theme) {
  window.location.replace(hash || '#/')
}

/** The page (its hash) that Activity was opened from */
export function useReturnTo(): string {
  return useSyncExternalStore(subscribe, () => behind.activity)
}

/** Back to the page Activity was opened from */
export function leaveActivity() {
  window.location.hash = behind.activity
}

/** The tag whose notes are shown (#/tag/<name>), or null */
const tagOfHash = () => {
  const m = /^#\/tag\/(.+)$/.exec(pageHash())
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
  return route === null && activity === null && tag === null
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
