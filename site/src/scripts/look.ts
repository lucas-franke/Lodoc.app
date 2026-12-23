import { APPEARANCE_KEY, applyAppearance, DEFAULT_APPEARANCE, readAppearance } from '../../../src/lib/appearance'
import type { Style } from '../../../src/lib/appearance-options'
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

/** The shape each theme spreads in (site.css, data-theme-switch): Friendly's is the star of its buddies */
const SHAPES: Record<Style, 'star' | 'circle' | 'square'> = { friendly: 'star', tactile: 'circle', quiet: 'square' }

let star: string | undefined
/** The star as a mask with a soft edge, drawn once: like the buddies' bloom (src/lib/buddies.ts), its bumps deeper, as
    they have to show at the size of the page. CSS has no gradient in this shape. */
function starMask() {
  if (star) return star
  const SIZE = 384
  const BUMP = 0.14
  const SOFT = 0.16
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = SIZE
  const context = canvas.getContext('2d')
  if (!context) return 'none'
  const image = context.createImageData(SIZE, SIZE)
  for (let i = 0; i < SIZE * SIZE; i++) {
    // From the middle, where 1 is the star's mean radius
    const x = (((i % SIZE) + 0.5) / SIZE - 0.5) * 2 * (1 + BUMP)
    const y = ((Math.floor(i / SIZE) + 0.5) / SIZE - 0.5) * 2 * (1 + BUMP)
    const edge = 1 + BUMP * Math.cos(7 * Math.atan2(x, -y))
    image.data[i * 4 + 3] = 255 * Math.min(1, Math.max(0, (1 - Math.hypot(x, y) / edge) / SOFT))
  }
  context.putImageData(image, 0, 0)
  return (star = `url(${canvas.toDataURL()})`)
}

let latest: ViewTransition | undefined

// While a transition runs, the browser sees only <html> under the pointer, not the page: the picker's buttons keep their
// hand all the same
const pointer = { x: -1, y: -1 }
function keepHand() {
  const over = [...document.querySelectorAll('[data-theme-picker] button')].some((button) => {
    const box = button.getBoundingClientRect()
    return pointer.x >= box.left && pointer.x <= box.right && pointer.y >= box.top && pointer.y <= box.bottom
  })
  root.style.cursor = over ? 'pointer' : ''
}
for (const type of ['pointermove', 'pointerdown'] as const)
  document.addEventListener(type, (e) => {
    pointer.x = e.clientX
    pointer.y = e.clientY
    if (latest) keepHand()
  })

/**
 * Shows the website in a theme from now on, on every page. With `from` (the button that was pressed) the new look comes
 * in with the theme switch's own transition, otherwise with a short cross-fade; at once with less motion.
 */
export function pickLook(next: SitePick, from?: Element) {
  pick = next
  saveSitePick(next)
  if (root.dataset.motion !== 'full' || !('startViewTransition' in document)) return show()
  delete root.dataset.themeSwitch
  if (from) {
    const box = from.getBoundingClientRect()
    const x = box.left + box.width / 2
    const y = box.top + box.height / 2
    // How far the page reaches from there, sideways and up or down
    const across = Math.max(x, innerWidth - x)
    const along = Math.max(y, innerHeight - y)
    const shape = SHAPES[next.style]
    root.dataset.themeSwitch = shape
    root.style.setProperty('--switch-x', `${x}px`)
    root.style.setProperty('--switch-y', `${y}px`)
    root.style.setProperty('--switch-r', `${shape === 'square' ? Math.max(across, along) : Math.hypot(across, along)}px`)
    if (shape === 'star') root.style.setProperty('--switch-star', starMask())
  }
  const transition = document.startViewTransition(show)
  latest = transition
  keepHand()
  void transition.finished.finally(() => {
    // Another one may have started meanwhile: these are its own then
    if (latest !== transition) return
    latest = undefined
    root.style.cursor = ''
    delete root.dataset.themeSwitch
    for (const name of ['--switch-x', '--switch-y', '--switch-r', '--switch-star']) root.style.removeProperty(name)
  })
}

// Every click goes to <html> then, too. It ends the transition instead and goes where it was
// meant to, so the next theme can be picked, or a link followed, right away.
document.addEventListener('click', (e) => {
  const running = latest
  if (!running || e.target !== root || e.ctrlKey || e.metaKey || e.shiftKey) return
  running.skipTransition()
  void running.finished.then(() => {
    const target = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('a, button, input, textarea, label')
    target?.focus({ preventScroll: true })
    target?.click()
  })
})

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
