import { APPEARANCE_KEY, applyAppearance, DEFAULT_APPEARANCE, readAppearance } from '../../../src/lib/appearance'
import { readSitePick, saveSitePick, SITE_PICK_KEY, type SitePick } from '../../../src/lib/site-pick'
import { followThemeColor } from '../../../src/lib/theme-color'
import { siteLook } from '../lib/site-look'
import { followTheme } from './theme'

// Every page of the website in the theme picked on the About page (Friendly until then; lib/site-look.ts), with the
// reader's Contrast and Motion from the app. The inline script in Base.astro sets it all before the first paint; this
// runs the app's own applyAppearance on top, which also follows the system's contrast and motion settings.

const root = document.documentElement
const EVENT = 'lodoc:sitepick'
// Kept here too, for browsers that don't let the page save it
let pick: SitePick | null = readSitePick()

export const currentPick = (): SitePick => pick ?? { style: DEFAULT_APPEARANCE.style, tint: siteLook(DEFAULT_APPEARANCE.style).tint }

function show() {
  const { contrast, motion } = readAppearance()
  const { style, tint } = currentPick()
  applyAppearance({ ...siteLook(style, tint), contrast, motion })
  window.dispatchEvent(new CustomEvent(EVENT))
}

/** Shows the website in a theme from now on, on every page: a short cross-fade, or at once with less motion */
export function pickLook(next: SitePick) {
  pick = next
  saveSitePick(next)
  if (root.dataset.motion === 'full' && 'startViewTransition' in document) document.startViewTransition(show)
  else show()
}

/** Calls back whenever the website's theme changes, here or in another tab */
export const onLookChange = (callback: () => void) => window.addEventListener(EVENT, callback)

show()
followTheme()
// The phone's status bar in the page's colour, dark mode included
followThemeColor()
// A theme picked here, or Contrast or Motion changed in the app, in another tab
window.addEventListener('storage', (e) => {
  if (e.key === SITE_PICK_KEY) pick = readSitePick()
  if (e.key === SITE_PICK_KEY || e.key === APPEARANCE_KEY) show()
})
