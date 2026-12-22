import { THEME_HASH } from '@/lib/theme-hash'

// Settings lies over the page it was opened from, and so does the question a shared theme's link asks. Both have
// addresses of their own (#/settings/…, #/theme/…), so the page under them isn't in the address any more: it is
// remembered here, and the app keeps showing it. Pure, so it can be tested; hooks/useRoute.ts holds the one that is in use.

/** Kept in the history entry of Settings: how many steps back the page under it is, and which page that is */
export interface SettingsEntry {
  /** null: not known (Lodoc was opened right in Settings) */
  depth: number | null
  from: string
}

export interface Behind {
  /** The page under Settings ('' is the overview) */
  settings: string
  /** What a shared theme's link was opened over: a page, or Settings. null: Lodoc was opened with it */
  theme: string | null
  /** The page Activity was opened from */
  activity: string
  /** The history entry of the open Settings */
  entry: SettingsEntry | null
}

export const NOTHING_BEHIND: Behind = { settings: '', theme: null, activity: '', entry: null }

export const isSettingsHash = (hash: string) => /^#\/settings(\/|$)/.test(hash)
const isThemeHash = (hash: string) => hash.startsWith(THEME_HASH)
const isActivityHash = (hash: string) => hash.startsWith('#/activity') || hash === '#/trash'

/** The page to show at an address: under Settings or a shared theme the one they were opened over, else its own */
export function pageAt(hash: string, behind: Behind): string {
  if (isSettingsHash(hash)) return behind.settings
  if (isThemeHash(hash)) return behind.theme === null ? '' : pageAt(behind.theme, behind)
  return hash
}

/** After going from one address to another. `saved`: what that history entry already holds, if it was visited before */
export function moved(was: Behind, from: string, to: string, saved: SettingsEntry | null = null): Behind {
  const page = pageAt(from, was)
  const next: Behind = { ...was, entry: null }
  if (isThemeHash(to)) {
    if (!isThemeHash(from)) next.theme = from
    // Settings may come back once the question is answered
    next.entry = was.entry
  } else if (isSettingsHash(to)) {
    const origin = isThemeHash(from) ? was.theme : from
    const before = was.entry?.depth ?? null
    const depth = origin === null ? null : !isSettingsHash(origin) ? 1 : before === null ? null : before + 1
    next.entry = saved ?? { depth, from: page }
    next.settings = next.entry.from
  } else if (isActivityHash(to) && !isActivityHash(page)) {
    // Moving between its tabs, or closing Settings over it, keeps where Activity leads back to
    next.activity = page
  }
  return next
}
