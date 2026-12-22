// The phone's status bar (and an installed app's title bar) takes its color from <meta name="theme-color">.
// index.html has plain light/dark values for the first paint; from then on it follows the page background,
// so a tint or dark mode shows up there too instead of a slightly different grey.

/** The color as #rrggbb, since neither theme-color nor the manifest understand oklch everywhere */
function toHex(color: string) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 1
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  ctx.fillStyle = color
  ctx.fillRect(0, 0, 1, 1)
  const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data
  return '#' + [r, g, b].map((n) => n.toString(16).padStart(2, '0')).join('')
}

/**
 * Keeps theme-color in step with the background: theme (class) and appearance (data attributes, variables).
 * `onColor` hears the color at the start and whenever it changes.
 */
export function followThemeColor(onColor?: (color: string) => void) {
  let frame = 0
  let last = ''
  const sync = () => {
    const color = toHex(getComputedStyle(document.body).backgroundColor)
    if (!color) return
    for (const meta of document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')) {
      if (meta.content !== color) meta.content = color
    }
    if (color !== last) onColor?.(color)
    last = color
  }
  const schedule = () => {
    cancelAnimationFrame(frame)
    frame = requestAnimationFrame(sync)
  }
  new MutationObserver(schedule).observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'style', 'data-style', 'data-tint', 'data-tint-surfaces', 'data-gradient'] })
  schedule()
}

/**
 * Android paints the bar at the bottom of an installed app (the one with the gesture handle) in the manifest's
 * theme_color, not in the page's, and the page can't draw behind it. So the color is left here for the service worker,
 * which puts it into the manifest it hands out (sw.js in vite.config.ts). Chrome looks at the manifest about once a
 * day and then updates the installed app, so the bar follows a new theme later, not at once.
 */
export function keepInstalledColor(color: string) {
  if (!('caches' in window)) return
  // Only a color that stays: not the one before the theme is there, nor each one on the way through a color picker
  clearTimeout(keeping)
  keeping = window.setTimeout(() => {
    caches
      .open('installed-look')
      .then((cache) => cache.put('installed/color', new Response(color)))
      .catch(() => undefined) // no storage left: the bar keeps its color
  }, 500)
}
let keeping: number | undefined
