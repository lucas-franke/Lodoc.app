import { DEFAULT_APPEARANCE, RADIUS_PRESETS, STYLES, TEXTURE_STRENGTH_DEFAULT, TINTS, withTheme, type Appearance, type Style, type Tint } from '../../../src/lib/appearance'

/**
 * The website in one of the three themes, with the top bar floating: Lodoc's default (Friendly) until one is picked on
 * the About page (components/ThemePicker.astro, src/lib/site-pick.ts). They are as in the app; Friendly has its
 * tint on the page too. Light or dark and the app's Contrast and Motion come from
 * the reader (Base.astro, scripts/look.ts).
 */
export function siteLook(style: Style, tint?: Tint): Appearance {
  const look: Appearance = { ...withTheme(DEFAULT_APPEARANCE, style), sidebar: 'floating' }
  if (style === 'friendly') look.colorOn = 'both'
  return tint ? { ...look, tint } : look
}

/** The size behind the corners, --corner (src/styles/corners.css) */
const cornerOf = (look: Appearance) => `${RADIUS_PRESETS.find((r) => r.id === look.corners)!.px / 16}rem`

/** What the inline script in Base.astro needs to show a pick before the first paint: the same as applyAppearance sets */
export const siteLooks = Object.fromEntries(
  STYLES.map(({ id }) => {
    const look = siteLook(id)
    return [id, { tint: look.tint, corners: look.corners, corner: cornerOf(look), surfaces: look.colorOn !== 'accent', accent: look.colorOn !== 'background', texture: look.texture, strength: look.textureStrength / TEXTURE_STRENGTH_DEFAULT }]
  }),
)
export const siteTints = Object.fromEntries(TINTS.map((t) => [t.id, [t.hue, t.chroma]]))

const first = siteLook(DEFAULT_APPEARANCE.style)
const tint = TINTS.find((t) => t.id === first.tint)!

/** The look without a pick, written on <html> so the page has it without scripts too */
export const siteLookAttributes = {
  'data-style': first.style,
  'data-tint': tint.id,
  'data-tint-surfaces': 'true',
  'data-accent': 'true',
  'data-corners': first.corners,
  'data-page-font': first.pageFont,
  'data-texture': first.texture,
  'data-site-nav': 'floating',
  style: `--tint-h: ${tint.hue}; --tint-c: ${tint.chroma}; --corner: ${cornerOf(first)};`,
}
