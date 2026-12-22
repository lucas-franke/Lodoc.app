// The choices in the Appearance panel (tints, textures, corners…), without anything else: the website's
// appearance demo uses them too (site/), so it offers exactly what the app does. lib/appearance.ts re-exports
// them along with the stored settings.

/**
 * Tints as oklch hue and chroma; index.css derives every surface color from --tint-h / --tint-c. Grey (id neutral, its name up
 * to 0.9) is plain grey in every style. Periwinkle is Friendly's own (STYLES), a touch paler than the others, so their
 * pages stay close to white.
 */
export const TINTS = [
  { id: 'neutral', name: 'Grey', hue: 0, chroma: 0 },
  // A fuller swatch than the others: at their strength it reads as peach
  { id: 'orange', name: 'Orange', hue: 55, chroma: 0.02, swatchChroma: 0.14 },
  { id: 'rose', name: 'Rose', hue: 10, chroma: 0.018 },
  { id: 'sage', name: 'Sage', hue: 150, chroma: 0.018 },
  { id: 'sky', name: 'Sky', hue: 240, chroma: 0.018 },
  { id: 'periwinkle', name: 'Periwinkle', hue: 272, chroma: 0.012 },
  { id: 'lavender', name: 'Lavender', hue: 295, chroma: 0.02 },
] as const

export type Tint = (typeof TINTS)[number]['id']

/** The page background a tint produces (same numbers as the --background rules in index.css) */
export function tintColor(t: (typeof TINTS)[number], mode: 'light' | 'dark') {
  if (t.id === 'neutral') return mode === 'light' ? 'oklch(1 0 0)' : 'oklch(0.145 0 0)'
  return mode === 'light' ? `oklch(0.985 ${t.chroma} ${t.hue})` : `oklch(0.17 ${t.chroma * 0.8} ${t.hue})`
}

/**
 * A tint's swatch in Settings (and the components page): a fuller shade of its hue, since the page colors themselves
 * are too pale to tell apart at this size; Grey is the plain page. Only the swatch: the page keeps the colors above.
 */
export function tintSwatchColor(t: (typeof TINTS)[number], mode: 'light' | 'dark') {
  if (t.id === 'neutral') return mode === 'light' ? 'oklch(1 0 0)' : 'oklch(0.32 0 0)'
  // The same strength for every hue, Periwinkle's paler page included
  return `oklch(${mode === 'dark' ? 0.55 : 0.78} ${'swatchChroma' in t ? t.swatchChroma : 0.095} ${t.hue})`
}

export const RADIUS_PRESETS = [
  { id: 'sharp', name: 'Sharp', px: 0 },
  { id: 'rounded', name: 'Rounded', px: 10 },
  { id: 'round', name: 'Round', px: 14 },
] as const
export type Corners = (typeof RADIUS_PRESETS)[number]['id']

/** Textures: behind the text on the page, Grain on the sidebar too. Shapes is a pattern in the colours of the little characters */
export const TEXTURES = [
  { id: 'none', name: 'None' },
  { id: 'grain', name: 'Grain' },
  { id: 'laid', name: 'Laid paper' },
  { id: 'dots', name: 'Dot grid' },
  { id: 'squared', name: 'Squared paper' },
  { id: 'shapes', name: 'Shapes' },
] as const
export type Texture = (typeof TEXTURES)[number]['id']
export const TEXTURE_IDS = TEXTURES.map((t) => t.id) as [Texture, ...Texture[]]

/** Texture strength in percent; 50 is each texture's tuned default, 100 twice as strong */
export const TEXTURE_STRENGTH_DEFAULT = 50

/** Where a tint's colour shows */
export type ColorOn = 'background' | 'accent' | 'both'

/**
 * The fonts of an own theme, for menus and for notes; all bundled, and loaded only where they are used. Geist Mono
 * is wider than the others, so menus get it a little smaller (index.css, Geist Mono UI). Shantell Sans is the
 * handwritten one: open (OFL) like the others, with a real bold and italic, and readable in long notes.
 */
export const FONTS = [
  { id: 'google-sans', name: 'Google Sans Flex', family: "'Google Sans Flex Variable', 'Geist Variable', sans-serif" },
  { id: 'geist', name: 'Geist', family: "'Geist Variable', sans-serif" },
  { id: 'plex', name: 'IBM Plex Sans', family: "'IBM Plex Sans Variable', 'Geist Variable', sans-serif" },
  { id: 'source-serif', name: 'Source Serif', family: "'Source Serif 4 Variable', ui-serif, Georgia, serif" },
  { id: 'geist-mono', name: 'Geist Mono', family: "'Geist Mono Variable', ui-monospace, monospace", menuFamily: "'Geist Mono UI', 'Geist Mono Variable', ui-monospace, monospace" },
  { id: 'shantell', name: 'Shantell Sans', family: "'Shantell Sans Variable', 'Geist Variable', sans-serif" },
] as const
export type Font = (typeof FONTS)[number]['id']
export const FONT_IDS = FONTS.map((f) => f.id) as [Font, ...Font[]]
export const fontOf = (id: string) => FONTS.find((f) => f.id === id) ?? FONTS[0]
/** A font's CSS family in menus and buttons */
export const menuFamily = (id: string) => {
  const font = fontOf(id)
  return 'menuFamily' in font ? font.menuFamily : font.family
}

/** What every theme starts with: a plain page, and notes in the font of its menus */
const PLAIN = { noteFont: 'menus', texture: 'none', textureStrength: TEXTURE_STRENGTH_DEFAULT } as const

/**
 * The styles: the character of Lodoc's buttons, cards and fields (depth, fills, lines and small touches; the shapes come
 * from Corners alone, styles/corners.css). Each one's
 * look lives in CSS under [data-style='…'] (tokens.css, index.css); here what the code needs: names for Settings, and
 * the rest of the theme that is built on it. Each is a ready-made theme as it comes, with its tint the only
 * thing to choose; in the themes people make themselves, every value is up to them (lib/appearance.ts, withTheme).
 * - Friendly (the default): squircle corners (Rounded), a brand colour from the tint, pastel touches, the characters, Google Sans Flex.
 * - Tactile: like a well-made device: keys and slabs lit from above on a light grey housing, wells for fields and
 *   what is chosen, one signal colour (orange, its own tint), and a faint grain like the surface of its housing.
 * - Neutral: the plain grey look with sharp corners, colour only where you add it. Its id stays quiet, its name up to 0.9,
 *   as it is in saved looks, backups and shared links (and neutral is the id of the tint Grey).
 * `gradient: false`: the style doesn't show the Gradient (Tactile's shadows need a flat surface).
 */
export const STYLES = [
  { id: 'friendly', name: 'Friendly', hint: 'Rounded, with little characters', gradient: true, defaults: { uiFont: 'google-sans', tint: 'periwinkle', corners: 'rounded', colorOn: 'accent', gradient: true, characters: true, ...PLAIN } },
  { id: 'tactile', name: 'Tactile', hint: 'Raised keys, like a device', gradient: false, defaults: { uiFont: 'plex', tint: 'orange', corners: 'rounded', colorOn: 'accent', gradient: true, characters: false, ...PLAIN, texture: 'grain', textureStrength: 30 } },
  { id: 'quiet', name: 'Neutral', hint: 'Flat, with sharp corners', gradient: true, defaults: { uiFont: 'geist', tint: 'neutral', corners: 'sharp', colorOn: 'both', gradient: true, characters: false, ...PLAIN } },
] as const satisfies readonly {
  id: string
  name: string
  hint: string
  gradient: boolean
  defaults: { uiFont: Font; tint: Tint; corners: Corners; colorOn: ColorOn; gradient: boolean; characters: boolean; noteFont: 'menus'; texture: Texture; textureStrength: number }
}[]
export type Style = (typeof STYLES)[number]['id']
export const STYLE_IDS = STYLES.map((s) => s.id) as [Style, ...Style[]]

/** A style's entry (Friendly for anything unknown) */
export const styleOf = (style: string) => STYLES.find((s) => s.id === style) ?? STYLES[0]
