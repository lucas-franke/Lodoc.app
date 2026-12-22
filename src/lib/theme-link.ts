import { cleanName, parseTheme, type ThemeValues } from './appearance'
import { THEME_HASH } from './theme-hash'

// A theme as a link: …/#/theme/<code>. The whole theme is in the code (its name and values as short JSON, base64url),
// behind the #, so it is never sent to a server. Whoever opens the link sees the theme first and decides whether to
// add it (components/SharedThemeDialog.tsx). A code may come from anyone: whatever is in it goes through the same
// checks as saved settings, and the name is only ever shown as text.

export type SharedTheme = { name: string; values: ThemeValues }

/** The version in front of the code, should its form ever change */
const VERSION = '1'
/** Longer than any theme with a name; anything beyond isn't one */
const MAX_CODE = 1000

/** Short names for the values, so links stay short. Never reuse one for something else, the earlier ones below included */
const KEYS: Record<keyof ThemeValues, string> = {
  style: 's',
  tint: 't',
  colorOn: 'o',
  corners: 'c',
  gradient: 'g',
  texture: 'x',
  textureStrength: 'xs',
  characters: 'b',
  uiFont: 'f',
  noteFont: 'fn',
}
/** In links from up to 0.9, only read: the grain, now a texture (parseTheme) */
const EARLIER_KEYS = { uiGrain: 'r', uiGrainStrength: 'rs' }

export function encodeTheme({ name, values }: SharedTheme): string {
  const short: Record<string, unknown> = { n: name }
  for (const [key, id] of Object.entries(KEYS)) short[id] = values[key as keyof ThemeValues]
  const bytes = new TextEncoder().encode(JSON.stringify(short))
  return `${VERSION}.${btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')}`
}

/** The theme in a code, or null where there is none (cut off, changed, or from a newer Lodoc) */
export function decodeTheme(code: string): SharedTheme | null {
  if (code.length > MAX_CODE || !code.startsWith(`${VERSION}.`)) return null
  try {
    const binary = atob(code.slice(VERSION.length + 1).replaceAll('-', '+').replaceAll('_', '/'))
    const text = new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(binary, (c) => c.charCodeAt(0)))
    const short: unknown = JSON.parse(text)
    // Every theme names its style; without one it is something else
    if (!short || typeof short !== 'object' || typeof (short as Record<string, unknown>).s !== 'string') return null
    const from = short as Record<string, unknown>
    const values = parseTheme(Object.fromEntries(Object.entries({ ...KEYS, ...EARLIER_KEYS }).map(([key, id]) => [key, from[id]])))
    return { name: cleanName(typeof from.n === 'string' ? from.n : ''), values }
  } catch {
    return null
  }
}

/** The link to a theme, at the address Lodoc is open at */
export const themeLink = (theme: SharedTheme) => new URL(THEME_HASH + encodeTheme(theme), window.location.href).href
