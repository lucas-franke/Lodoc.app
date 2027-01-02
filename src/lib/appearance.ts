import { nanoid } from 'nanoid'
import { z } from 'zod'
import { showLaidPaper } from './paper-texture'
import {
  FONT_IDS,
  fontOf,
  menuFamily,
  RADIUS_PRESETS,
  STYLE_IDS,
  STYLES,
  styleOf,
  TEXTURE_IDS,
  TEXTURE_STRENGTH_DEFAULT,
  TEXTURES,
  TINTS,
  type ColorOn,
  type Corners,
  type Style,
  type Texture,
  type Tint,
} from './appearance-options'

export * from './appearance-options'

// Appearance settings: one object, remembered in this browser and applied to <html> as data attributes
// and CSS variables. index.css turns them into the look (tinted surfaces, gradient, floating sidebar, grain).

/**
 * Text size: a scale for all of Lodoc (menus, sidebar, buttons, notes and boards), set as the root font size, so
 * everything measured in rem grows with it, like zooming the page. Larger is there for reading comfort.
 */
export const TEXT_SIZES = { small: 1, default: 1.125, large: 1.25 } as const
export type TextSize = keyof typeof TEXT_SIZES
export const TEXT_SIZE_NAMES: Record<TextSize, string> = { small: 'Small', default: 'Default', large: 'Large' }
/**
 * The desktop layout: wide enough for the sidebar beside the page, and tall enough too unless there is a mouse. Below
 * it (phones, and a phone held sideways) the sidebar lies over the page, so it stays connected there. The same query
 * as the wide and narrow variants in index.css.
 */
export const WIDE_SCREEN = '(min-width: 48rem) and (min-height: 32rem), (min-width: 48rem) and (pointer: fine)'

const first = STYLES[0].defaults

/**
 * What a theme is made of. In Friendly, Tactile and Neutral only the tint is up to the user and the rest is the theme's
 * own (STYLES in appearance-options.ts); in a theme people make themselves all of it is.
 */
const themeFields = {
  /** The character of buttons, cards and fields: Friendly, Tactile or Neutral */
  style: z.enum(STYLE_IDS).catch(STYLES[0].id),
  tint: z.enum(TINTS.map((t) => t.id) as [Tint, ...Tint[]]).catch(first.tint),
  /**
   * Where a tint's colour shows: on the surfaces, in the accent (buttons, what is chosen, focus rings), or both. The
   * text keeps its own colour. Grey has no colour to show. It used to be tintOn, with the text in place of the accent: migrate
   */
  colorOn: z.enum(['background', 'accent', 'both']).catch(first.colorOn),
  corners: z.enum(['sharp', 'rounded', 'round']).catch(first.corners),
  /** A soft wash of colour from the top (Friendly: pastels; Neutral: the tint from the top left) */
  gradient: z.boolean().catch(first.gradient),
  /** Behind the text on the page; Grain lies on the sidebar too. Earlier ones: olderTexture */
  texture: z.enum(TEXTURE_IDS).catch('none'),
  textureStrength: z.number().int().min(0).max(100).catch(TEXTURE_STRENGTH_DEFAULT),
  /** The little shapes with faces (lib/buddies.ts) in empty places, on the Overview and in First steps */
  characters: z.boolean().catch(first.characters),
  /** The font of menus, buttons and everything around the notes */
  uiFont: z.enum(FONT_IDS).catch(first.uiFont),
  /** The font of notes: the same as the menus', or one of its own */
  noteFont: z.enum(['menus', ...FONT_IDS]).catch('menus'),
}
const themeSchema = z.object(themeFields)
export type ThemeValues = z.infer<typeof themeSchema>
const THEME_KEYS = Object.keys(themeFields) as (keyof ThemeValues)[]

/**
 * Up to 0.9 there was one more texture, Paper, and the grain was a switch of its own (uiGrain, with its strength), only
 * on the sidebar, menus and dialogs. Paper becomes Laid paper; the grain becomes the texture where there was none.
 */
function olderTexture(values: Record<string, unknown>): Record<string, unknown> {
  const { uiGrain, uiGrainStrength, ...out } = values
  if (out.texture === 'paper') out.texture = 'laid'
  const plain = out.texture === 'none' || !TEXTURE_IDS.includes(out.texture as Texture)
  if (uiGrain === true && plain) return { ...out, texture: 'grain', textureStrength: uiGrainStrength }
  return out
}

/**
 * Up to 0.9 the sizes were s (15px, too small to read well), m, l and xl, with m the default. What was l is the default
 * now. m was saved for everyone who never chose a size too, so it becomes today's default and not Small.
 */
const OLDER_TEXT_SIZES: Record<string, TextSize> = { s: 'small', m: 'default', l: 'default', xl: 'large' }

const isRecord = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x)

/** Any theme values, e.g. from a shared link (lib/theme-link.ts), including older ones: unknown or bad ones become defaults */
export const parseTheme = (values: Record<string, unknown>): ThemeValues => themeSchema.parse(olderTexture(values))

const DEFAULT_NAME = 'My theme'
const MAX_NAME = 40
/** A theme's name on one line and not too long, without characters that would turn the text around it (it may come from a link) */
export const cleanName = (name: string) =>
  [...name.replace(/[\p{Cc}\u200e\u200f\u202a-\u202e\u2066-\u2069\s]+/gu, ' ').trim()].slice(0, MAX_NAME).join('').trim() || DEFAULT_NAME

const ownThemeSchema = z.object({
  id: z.string().min(1).catch(() => nanoid(8)),
  name: z.string().catch(DEFAULT_NAME).transform(cleanName),
  ...themeFields,
})
export type OwnTheme = z.infer<typeof ownThemeSchema>
/** An own theme from elsewhere (sync), with defaults for values this version doesn't know and nothing besides */
export const parseOwnTheme = (saved: Record<string, unknown>): OwnTheme => ownThemeSchema.parse(olderTexture(saved))

const schema = z.object({
  /** The theme in use, value by value. Of a ready-made theme only the tint can differ from what it comes with */
  ...themeFields,
  /** The id of the own theme in use, or null with a ready-made one (then it is the style's) */
  own: z.string().nullable().catch(null),
  /** The themes people made or added from a link; the one in use is kept in step with the values above (changeLook) */
  ownThemes: z.array(ownThemeSchema).catch([]),
  /** The font of notes with a ready-made theme; an own theme has its noteFont */
  pageFont: z.enum(['sans', 'serif']).catch('sans'),
  textSize: z.enum(Object.keys(TEXT_SIZES) as [TextSize, ...TextSize[]]).catch('default'),
  sidebar: z.enum(['connected', 'floating']).catch('connected'),
  /** System follows prefers-contrast; "more" is high contrast */
  contrast: z.enum(['system', 'more', 'standard']).catch('system'),
  /** System follows prefers-reduced-motion; "full" animates even when the system asks for less */
  motion: z.enum(['system', 'reduce', 'full']).catch('system'),
})

/**
 * Earlier versions stored a free corner radius (px), a grain on/off switch (its texture no longer exists), a text
 * color of neutral, the tint's or one of its own, later a Tinted text switch (then tintOn: text in the tint's colour
 * meant the surfaces and the text), and then tintOn: the tint on the background, the text or both. The text is no
 * longer tinted; the accent is. Friendly's and Tactile's buttons always took the tint, so for them Background meant
 * what Both means now. The textures: olderTexture; the text sizes: OLDER_TEXT_SIZES.
 */
function migrate(saved: Record<string, unknown>): Record<string, unknown> {
  // Shapes was Friendly's until there were own themes: it stayed chosen in the other styles but didn't show
  const hidden = saved.texture === 'shapes' && 'style' in saved && saved.style !== 'friendly' && !('own' in saved) && !('custom' in saved)
  const out = olderTexture(hidden ? { ...saved, texture: 'none' } : saved)
  if (typeof saved.textSize === 'string' && Object.hasOwn(OLDER_TEXT_SIZES, saved.textSize)) out.textSize = OLDER_TEXT_SIZES[saved.textSize]
  if (Array.isArray(saved.ownThemes)) out.ownThemes = saved.ownThemes.map((t) => (isRecord(t) ? olderTexture(t) : t))
  if (typeof saved.radius === 'number' && !('corners' in saved))
    out.corners = saved.radius <= 4 ? 'sharp' : saved.radius <= 12 ? 'rounded' : 'round'
  if (typeof saved.textColor === 'string' && !('tintedText' in saved)) out.tintedText = saved.textColor !== 'neutral'
  if (typeof out.tintedText === 'boolean' && !('tintOn' in saved)) out.tintOn = out.tintedText ? 'both' : 'background'
  // Sand became Orange, Tactile's own tint; Tactile's Grey (neutral) signalled in orange before that, so a look from then keeps it
  if (out.tint === 'sand') out.tint = 'orange'
  if (saved.style === 'tactile' && out.tint === 'neutral' && !('colorOn' in saved)) out.tint = 'orange'
  if (typeof out.tintOn === 'string' && !('colorOn' in saved))
    out.colorOn = out.tintOn === 'text' ? 'accent' : out.tintOn === 'background' && saved.style === 'quiet' ? 'background' : 'both'
  // A look saved before there was a choice had the tint on both
  if ('style' in saved && !('colorOn' in out)) out.colorOn = 'both'
  delete out.radius
  delete out.grain
  delete out.textColor
  delete out.textTint
  delete out.tintedText
  delete out.tintOn
  return out
}

export type Appearance = z.infer<typeof schema>
export const DEFAULT_APPEARANCE: Appearance = schema.parse({})

export const themeValues = (a: ThemeValues) => Object.fromEntries(THEME_KEYS.map((k) => [k, a[k]])) as ThemeValues

/** The theme in use: the id of an own one, or the style of a ready-made one */
export const themeOf = (a: Appearance): string => a.own ?? a.style

/** The own theme in use, if it is one */
export const ownThemeOf = (a: Appearance) => a.ownThemes.find((t) => t.id === a.own)

/** Some settings changed; with an own theme in use, the theme takes them on */
export function changeLook(a: Appearance, patch: Partial<Appearance>): Appearance {
  const next = { ...a, ...patch }
  if (!next.own) return next
  return { ...next, ownThemes: next.ownThemes.map((t) => (t.id === next.own ? { ...t, ...themeValues(next) } : t)) }
}

/**
 * Another theme. Friendly, Tactile and Neutral come as they were made to be, with their own tint; an own theme comes as
 * it was left. Text size, sidebar, contrast and motion are no part of a theme and stay.
 */
export function withTheme(a: Appearance, theme: string): Appearance {
  const own = a.ownThemes.find((t) => t.id === theme)
  if (own) return { ...a, ...themeValues(own), own: own.id }
  const style = styleOf(theme)
  return { ...a, ...style.defaults, style: style.id, own: null }
}

/** The look in use as the values of a theme: a ready-made one keeps the font of notes beside it (pageFont) */
const valuesInUse = (a: Appearance): ThemeValues => ({
  ...themeValues(a),
  noteFont: a.own ? a.noteFont : a.pageFont === 'serif' ? 'source-serif' : 'menus',
})

/** "Evening", or "Evening 2" where there is one already */
function freeName(themes: readonly OwnTheme[], name: string) {
  const taken = new Set(themes.map((t) => t.name))
  if (!taken.has(name)) return name
  const base = name.replace(/ \d+$/, '')
  let n = 2
  while (taken.has(`${base} ${n}`)) n++
  return `${base} ${n}`
}

/** A new own theme, in use from then on: as the look is now, or with the values and name given (a shared one) */
export function addTheme(a: Appearance, values: ThemeValues = valuesInUse(a), name = DEFAULT_NAME): Appearance {
  const theme: OwnTheme = { id: nanoid(8), name: freeName(a.ownThemes, cleanName(name)), ...themeValues(values) }
  return withTheme({ ...a, ownThemes: [...a.ownThemes, theme] }, theme.id)
}

export function renameTheme(a: Appearance, id: string, name: string): Appearance {
  if (!name.trim()) return a
  return { ...a, ownThemes: a.ownThemes.map((t) => (t.id === id ? { ...t, name: cleanName(name) } : t)) }
}

/** Without an own theme; where it was in use, the ready-made one with its buttons takes over */
export function deleteTheme(a: Appearance, id: string): Appearance {
  const next = { ...a, ownThemes: a.ownThemes.filter((t) => t.id !== id) }
  return a.own === id ? withTheme(next, a.style) : next
}

/** A deleted theme back in its place (Undo); `use`: and in use again, as it was */
export function restoreTheme(a: Appearance, theme: OwnTheme, index: number, use = true): Appearance {
  const others = a.ownThemes.filter((t) => t.id !== theme.id)
  const next = { ...a, ownThemes: [...others.slice(0, index), theme, ...others.slice(index)] }
  return use ? withTheme(next, theme.id) : next
}

/** Own themes that another device added, changed or deleted. One in use here follows; deleted, a ready-made one takes over */
export function takeThemes(a: Appearance, changed: readonly OwnTheme[], deleted: readonly string[]): Appearance {
  let next = a
  for (const id of deleted) next = deleteTheme(next, id)
  for (const theme of changed) {
    const known = next.ownThemes.some((t) => t.id === theme.id)
    next = { ...next, ownThemes: known ? next.ownThemes.map((t) => (t.id === theme.id ? theme : t)) : [...next.ownThemes, theme] }
  }
  return changed.some((t) => t.id === next.own) ? withTheme(next, next.own!) : next
}

/** The look from before (Undo of Randomize and Reset all), with the own themes that came, went or changed since left as they are now */
export function restoreLook(now: Appearance, before: Appearance): Appearance {
  const own = ownThemeOf(before)
  const ownThemes = now.ownThemes.map((t) => (t.id === own?.id ? own : t))
  return { ...before, ownThemes: own && !ownThemes.includes(own) ? [...ownThemes, own] : ownThemes }
}

/** What each panel of Settings › Appearance resets, besides Theme and the own theme (resetSection) */
const SECTION_KEYS = {
  text: ['textSize', 'pageFont'],
  layout: ['sidebar'],
} as const satisfies Record<string, readonly (keyof Appearance)[]>
export type AppearanceSection = 'theme' | 'own' | keyof typeof SECTION_KEYS

/**
 * One panel back to its defaults. Theme: the first theme with its own tint (own themes are kept).
 * The own theme: what the chosen buttons come with, the tint included.
 */
export function resetSection(a: Appearance, section: AppearanceSection): Appearance {
  if (section === 'theme') return withTheme(a, DEFAULT_APPEARANCE.style)
  if (section === 'own') return changeLook(a, styleOf(a.style).defaults)
  return { ...a, ...Object.fromEntries(SECTION_KEYS[section].map((k) => [k, DEFAULT_APPEARANCE[k]])) }
}

/** Everything back to the defaults, but for contrast and motion (Accessibility) and the own themes, which are kept */
export function resetAll(a: Appearance): Appearance {
  return { ...DEFAULT_APPEARANCE, contrast: a.contrast, motion: a.motion, ownThemes: a.ownThemes }
}

/** Whether two looks are the same (the own themes that aren't in use don't show, so they don't count) */
export const sameLook = (a: Appearance, b: Appearance) =>
  (Object.keys(a) as (keyof Appearance)[]).every((k) => k === 'ownThemes' || a[k] === b[k])

/** Where the settings are kept; the website (site/) reads Contrast and Motion from it */
export const APPEARANCE_KEY = 'localnotes:appearance'
/** The page font used to live in its own key (with a "mono" option that no longer exists) */
const OLD_FONT_KEY = 'localnotes:pageFont'

/** The corners and Colour on each style came with before (up to 0.9), besides today's (STYLES) */
const EARLIER_DEFAULTS: Record<Style, readonly [Corners, ColorOn][]> = {
  friendly: [['round', 'both']],
  tactile: [['rounded', 'both']],
  quiet: [['rounded', 'both']],
}

/**
 * For a look saved before there were own themes: whether anything besides the tint was changed from what the style
 * came with, then or now. What didn't show doesn't count: strengths of something switched off, the gradient in
 * Tactile, and Colour on with Grey.
 */
function wasCustomized(a: Appearance): boolean {
  const { gradient: showsGradient, defaults } = styleOf(a.style)
  if (a.texture !== 'none' || (showsGradient && !a.gradient)) return true
  return ![[defaults.corners, defaults.colorOn] as const, ...EARLIER_DEFAULTS[a.style]].some(
    ([corners, colorOn]) => a.corners === corners && (a.colorOn === colorOn || a.tint === 'neutral'),
  )
}

/**
 * Settings as saved (here or in a backup file), including older forms; unknown or bad values become defaults. Looks
 * from before there were styles become Friendly. Looks from before there were own themes become the ready-made theme
 * they were, as it is today, with their tint; the ones that were changed become an own theme and look as they did.
 */
export function parseAppearance(saved: Record<string, unknown>): Appearance {
  const a = schema.parse(migrate(saved))
  if (!('style' in saved)) return withTheme(a, 'friendly')
  if (!('own' in saved)) {
    // A theme used to take its fonts from its style and the font of notes
    const fonts = (style: string) => ({ uiFont: styleOf(style).defaults.uiFont, noteFont: a.pageFont === 'serif' ? ('source-serif' as const) : ('menus' as const) })
    const values: ThemeValues = { ...themeValues(a), ...fonts(a.style) }
    // For a short while there was one Custom theme: `custom` while it was on, `ownTheme` while it was not
    // Before that, the characters were Friendly's
    if (!('custom' in saved)) values.characters = a.style === 'friendly'
    if ('custom' in saved ? saved.custom === true : wasCustomized({ ...a, ...values })) return addTheme(a, values)
    const kept = saved.ownTheme
    if (isRecord(kept)) {
      const own = parseTheme(kept)
      a.ownThemes = addTheme(a, { ...own, ...fonts(own.style) }).ownThemes
    }
  }
  if (a.own && ownThemeOf(a)) return withTheme(a, a.own)
  return { ...withTheme(a, a.style), tint: a.tint }
}

export function readAppearance(): Appearance {
  try {
    const saved = JSON.parse(localStorage.getItem(APPEARANCE_KEY) ?? 'null') as Record<string, unknown> | null
    if (saved) return parseAppearance(saved)
    const oldFont = localStorage.getItem(OLD_FONT_KEY)
    return { ...DEFAULT_APPEARANCE, pageFont: oldFont === 'serif' ? 'serif' : 'sans' }
  } catch {
    return DEFAULT_APPEARANCE
  }
}

export function saveAppearance(settings: Appearance) {
  try {
    localStorage.setItem(APPEARANCE_KEY, JSON.stringify(settings))
    localStorage.removeItem(OLD_FONT_KEY)
  } catch {
    // per-browser convenience only
  }
}

const MORE_CONTRAST = '(prefers-contrast: more)'
const LESS_MOTION = '(prefers-reduced-motion: reduce)'

let applied: Appearance | null = null

const setOrClear = (el: HTMLElement, property: string, value: string | null | false) =>
  value ? el.style.setProperty(property, value) : el.style.removeProperty(property)

/**
 * Changes <html> with the page's CSS transitions off: a new tint or text size reaches nearly every element at once, and
 * each with a transition would run it, frame by frame. The new look is worked out before they come back, so what React
 * changes after this (a switch, the fill of a segmented control) still moves.
 */
function withoutTransitions(change: () => void) {
  const off = document.createElement('style')
  off.textContent = '*, *::before, *::after { transition: none !important }'
  document.head.append(off)
  change()
  // Reading the layout, not only a style: what is in a container query gets its styles with the layout
  void document.body.offsetHeight
  off.remove()
}

export function applyAppearance(a: Appearance) {
  // Nothing to hold back at the start, nor while the texture's strength is dragged
  const small = !applied || sameLook({ ...applied, textureStrength: a.textureStrength }, a)
  if (small) writeAppearance(a)
  else withoutTransitions(() => writeAppearance(a))
}

function writeAppearance(a: Appearance) {
  const root = document.documentElement
  // Follow the window across the wide/narrow line (the floating sidebar only applies on wide screens), and the
  // system's contrast and motion settings for "System"
  if (!applied)
    for (const query of [WIDE_SCREEN, MORE_CONTRAST, LESS_MOTION])
      window.matchMedia(query).addEventListener('change', () => applied && applyAppearance(applied))
  applied = a
  const system = (query: string) => window.matchMedia(query).matches
  const high = a.contrast === 'system' ? system(MORE_CONTRAST) : a.contrast === 'more'
  root.dataset.contrast = high ? 'high' : 'standard'
  root.dataset.motion = (a.motion === 'system' ? system(LESS_MOTION) : a.motion === 'reduce') ? 'reduce' : 'full'
  // High contrast: no gradient behind the text, and textures at less than half their strength. A style
  // may leave the gradient out too (Tactile).
  const textureScale = high ? 0.4 : 1
  root.dataset.style = a.style
  // The ready-made themes' fonts are in tokens.css; an own theme's are set here, over them
  const noteFont = a.noteFont === 'menus' ? a.uiFont : a.noteFont
  root.dataset.pageFont = a.own ? (noteFont === 'source-serif' ? 'serif' : 'sans') : a.pageFont
  setOrClear(root, '--ui-font', a.own && menuFamily(a.uiFont))
  setOrClear(root, '--page-font', a.own && fontOf(noteFont).family)
  root.dataset.tint = a.tint
  root.dataset.gradient = String(a.gradient && !high && styleOf(a.style).gradient)
  root.dataset.sidebar = a.sidebar === 'floating' && window.matchMedia(WIDE_SCREEN).matches ? 'floating' : 'connected'
  root.dataset.characters = String(a.characters)
  root.dataset.texture = a.texture
  // Laid paper is rendered by a shader on first use; until then (or without WebGL) textures.css shows a stand-in
  if (a.texture === 'laid') showLaidPaper()
  root.style.setProperty('--texture-strength', String((a.textureStrength / TEXTURE_STRENGTH_DEFAULT) * textureScale))
  const tint = TINTS.find((t) => t.id === a.tint) ?? TINTS[0]
  root.style.setProperty('--tint-h', String(tint.hue))
  root.style.setProperty('--tint-c', String(tint.chroma))
  // Where the tint shows: the surfaces (tokens.css skips them with data-tint-surfaces="false") and/or the accent
  // (data-accent="false": the style's own neutral one). Grey has no colour, so it is plain either way.
  root.dataset.tintSurfaces = String(a.colorOn !== 'accent')
  root.dataset.accent = String(a.colorOn !== 'background' && a.tint !== 'neutral')
  const corners = RADIUS_PRESETS.find((p) => p.id === a.corners) ?? RADIUS_PRESETS[1]
  root.dataset.corners = corners.id
  // --radius and everything rounded follows from it; Friendly's squircles take a larger radius (styles/corners.css)
  root.style.setProperty('--corner', `${corners.px / 16}rem`)
  // Text size scales everything in rem (index.css: html font-size), notes included
  root.style.setProperty('--ui-scale', String(TEXT_SIZES[a.textSize]))
}

const pick = <T,>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)]

/**
 * Random values for the own theme in use ("Randomize"): fonts, buttons, colours, corners, texture and small touches.
 * About half of them have a plain page. The texture's strength stays as it is, and so does all that is no part of a theme (text size, sidebar, contrast, motion,
 * light or dark). Mono stays a choice of one's own.
 */
export function randomAppearance(current: Appearance): Appearance {
  for (;;) {
    const next = changeLook(current, {
      style: pick(STYLES).id,
      tint: pick(TINTS).id,
      gradient: Math.random() < 0.5,
      // The tint on both stays the most common
      colorOn: pick(['both', 'both', 'both', 'background', 'accent'] as const),
      texture: Math.random() < 0.5 ? 'none' : pick(TEXTURES.filter((t) => t.id !== 'none')).id,
      corners: pick(RADIUS_PRESETS).id,
      characters: Math.random() < 0.5,
      uiFont: pick(['google-sans', 'geist', 'plex'] as const),
      noteFont: pick(['menus', 'menus', 'source-serif'] as const),
    })
    if (!sameLook(next, current)) return next
  }
}
