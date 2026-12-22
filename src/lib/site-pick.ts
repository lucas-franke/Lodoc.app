import { STYLE_IDS, styleOf, TINTS, type Style, type Tint } from './appearance-options'

// The theme picked on the website's About page: the website shows itself in it (site/src/scripts/look.ts), and a new
// Lodoc starts with it (hooks/useAppearance.ts, startWithSiteLook). Kept beside the app's own look, never in its place.

/** Not under localnotes:, the app's own keys: those mean that Lodoc has been used in this browser (pickForNewLodoc) */
export const SITE_PICK_KEY = 'lodoc:siteLook'
const APP_PREFIX = 'localnotes:'

export type SitePick = { style: Style; tint: Tint }

/** What was saved, or null if it isn't a theme; a tint that doesn't exist becomes the theme's own */
export function parseSitePick(saved: string | null): SitePick | null {
  try {
    const { style, tint } = (JSON.parse(saved ?? 'null') ?? {}) as Record<string, unknown>
    if (!STYLE_IDS.includes(style as Style)) return null
    return { style: style as Style, tint: TINTS.find((t) => t.id === tint)?.id ?? styleOf(style as Style).defaults.tint }
  } catch {
    return null
  }
}

export function readSitePick(): SitePick | null {
  try {
    return parseSitePick(localStorage.getItem(SITE_PICK_KEY))
  } catch {
    return null
  }
}

export function saveSitePick(pick: SitePick) {
  try {
    localStorage.setItem(SITE_PICK_KEY, JSON.stringify(pick))
  } catch {
    // for this visit only
  }
}

/**
 * The pick a new Lodoc starts with. Null once Lodoc has kept anything in this browser: a saved look alone isn't enough
 * to go by, as people who never changed theirs have none.
 */
export function pickForNewLodoc(storage: Pick<Storage, 'length' | 'key' | 'getItem'>): SitePick | null {
  for (let i = 0; i < storage.length; i++) if (storage.key(i)?.startsWith(APP_PREFIX)) return null
  return parseSitePick(storage.getItem(SITE_PICK_KEY))
}
