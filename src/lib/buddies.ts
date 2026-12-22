// Buddies: small shapes with simple faces, the Friendly theme's bit of fun, or an own one's (empty places, the overview, the
// website). Geometric and organic shapes in soft colours, two dots for eyes and a line for a mouth. Drawn here once
// as SVG markup, so the app (components/Buddy.tsx) and the website (site/src/components/Buddy.astro) show the same
// ones. Always decorative: whoever shows one hides it from screen readers.

import type { Tint } from './appearance-options'

export const BUDDY_SHAPES = ['dot', 'block', 'arch', 'puff', 'bloom', 'peak', 'pebble'] as const
export type BuddyShape = (typeof BUDDY_SHAPES)[number]

export const BUDDY_COLORS = ['sky', 'peach', 'butter', 'mint', 'lilac', 'rose', 'blue', 'red', 'yellow', 'green', 'paper'] as const
/** The soft ones, for the app; the website also uses the bold primaries and paper (white) */
export const SOFT_COLORS = ['sky', 'peach', 'butter', 'mint', 'lilac', 'rose'] as const
export type BuddyColor = (typeof BUDDY_COLORS)[number]

export const BUDDY_FACES = ['happy', 'glad', 'wink', 'calm', 'oh', 'laugh', 'shy', 'tongue'] as const
export type BuddyFace = (typeof BUDDY_FACES)[number]

/** Every tint has a face of its own: the chosen swatch shows it where the characters are on (Settings, the website) */
export const TINT_FACES: Record<Tint, BuddyFace> = {
  neutral: 'calm',
  orange: 'laugh',
  rose: 'shy',
  sage: 'tongue',
  sky: 'oh',
  periwinkle: 'glad',
  lavender: 'wink',
}

/** Fills: the pastels a few shades fuller, so a buddy reads on the page and on its soft fill, in light and dark */
export const BUDDY_FILLS: Record<BuddyColor, string> = {
  sky: 'oklch(0.8 0.1 235)',
  peach: 'oklch(0.8 0.12 48)',
  butter: 'oklch(0.89 0.13 95)',
  mint: 'oklch(0.83 0.11 160)',
  lilac: 'oklch(0.78 0.11 300)',
  rose: 'oklch(0.81 0.1 10)',
  // Bold primaries, for shapes with an outline
  blue: 'oklch(0.6 0.19 258)',
  red: 'oklch(0.63 0.21 29)',
  yellow: 'oklch(0.85 0.16 86)',
  green: 'oklch(0.68 0.17 150)',
  paper: 'oklch(0.995 0 0)',
}
/** The face: one dark ink on every fill (they are all light) */
export const BUDDY_INK = 'oklch(0.24 0.03 270)'
/** Cheeks and tongues: a red that shows on every fill, rose included */
const BLUSH = 'oklch(0.66 0.18 18)'

/** A circle with a wavy edge: `bumps` bumps of `depth` around radius `r` */
function scallop(bumps: number, r: number, depth: number) {
  const points: string[] = []
  const steps = bumps * 12
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * Math.PI * 2
    const radius = r + depth * Math.cos(a * bumps)
    points.push(`${(20 + radius * Math.cos(a)).toFixed(2)} ${(20 + radius * Math.sin(a)).toFixed(2)}`)
  }
  return `M${points.join(' L')} Z`
}

/** The shapes in a 40 × 40 box, faces at the same place (eyes on y 19, mouth below) */
const SHAPES: Record<BuddyShape, string> = {
  dot: '<circle cx="20" cy="20" r="17.5"/>',
  block: '<rect x="3" y="3" width="34" height="34" rx="11"/>',
  arch: '<path d="M4 36.5 V21 A16 16 0 0 1 36 21 V36.5 Z"/>',
  puff: '<path d="M20 3.5 C26 3.5 29.5 7 30.5 10.5 C35 11.5 37.5 15.5 37 20.5 C36.8 25 34 28.3 30.8 29.5 C29.8 34 25.5 37 20 36.6 C14.5 37 10.2 34 9.2 29.5 C6 28.3 3.2 25 3 20.5 C2.5 15.5 5 11.5 9.5 10.5 C10.5 7 14 3.5 20 3.5 Z"/>',
  bloom: `<path d="${scallop(7, 16.2, 1.5)}"/>`,
  peak: '<path d="M20 4.5 C22.4 4.5 23.6 6 24.8 8.2 L36.2 29.6 C38 33 36.3 36 32.5 36 L7.5 36 C3.7 36 2 33 3.8 29.6 L15.2 8.2 C16.4 6 17.6 4.5 20 4.5 Z"/>',
  pebble: '<path d="M8 12 C11 5 26 3 32.5 9 C38.5 14.5 37.5 27 31 32.5 C24.5 38 11.5 37 6.5 30 C2.5 24.5 4.8 17.5 8 12 Z"/>',
}

/** Eyes and mouth, drawn with round strokes */
function face(kind: BuddyFace, y: number) {
  // buddy-eye: the website lets open eyes blink now and then (site.css)
  const eye = (x: number) => `<circle class="buddy-eye" cx="${x}" cy="${y}" r="1.9" fill="${BUDDY_INK}" stroke="none"/>`
  const smile = `<path d="M15.6 ${y + 5} Q20 ${y + 9} 24.4 ${y + 5}"/>`
  const lid = (x: number) => `<path d="M${x - 2} ${y + 0.6} Q${x} ${y - 1.8} ${x + 2} ${y + 0.6}"/>`
  const shut = (x: number) => `<path d="M${x - 2} ${y - 0.4} Q${x} ${y + 1.8} ${x + 2} ${y - 0.4}"/>`
  switch (kind) {
    case 'happy':
      return eye(15) + eye(25) + smile
    case 'glad':
      return lid(15) + lid(25) + smile
    case 'wink':
      return eye(15) + lid(25) + smile
    case 'calm':
      return shut(15) + shut(25) + `<path d="M17.4 ${y + 5.6} Q20 ${y + 7.4} 22.6 ${y + 5.6}"/>`
    case 'oh':
      return eye(15) + eye(25) + `<circle cx="20" cy="${y + 6.4}" r="1.8" fill="none"/>`
    case 'laugh':
      return (
        lid(15) +
        lid(25) +
        `<path d="M14.8 ${y + 4.4} H25.2 Q24.8 ${y + 11.2} 20 ${y + 11.2} Q15.2 ${y + 11.2} 14.8 ${y + 4.4} Z" fill="${BUDDY_INK}"/>` +
        `<ellipse cx="20" cy="${y + 9.6}" rx="2.7" ry="1.5" fill="${BLUSH}" stroke="none"/>`
      )
    case 'shy': {
      const cheek = (x: number) => `<ellipse cx="${x}" cy="${y + 4.2}" rx="2.7" ry="1.8" fill="${BLUSH}" stroke="none"/>`
      return eye(15) + eye(25) + cheek(10.6) + cheek(29.4) + `<path d="M17.2 ${y + 5} Q20 ${y + 7.6} 22.8 ${y + 5}"/>`
    }
    case 'tongue':
      // The tongue first, so the mouth's line lies over its top
      return eye(15) + eye(25) + `<path d="M19.4 ${y + 6.4} V${y + 9} a2.3 2.3 0 0 0 4.6 0 V${y + 5.6} Z" fill="${BLUSH}" stroke-width="1.2"/>` + smile
  }
}

/** The part of a buddy's box around its face, so the face fills a small dot */
export const FACE_BOX = '6 8 28 28'
/** Only a face, for something round that has its own fill (a color swatch): inner markup for an <svg viewBox={FACE_BOX}> */
export function faceMarkup(kind: BuddyFace, y = 19) {
  return `<g fill="none" stroke="${BUDDY_INK}" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${face(kind, y)}</g>`
}

/**
 * A buddy's inner SVG markup, for an <svg viewBox="0 0 40 40">. `outline` draws a thin dark edge around the shape
 * (sticker-like, for the bold colours); `face: null` leaves the face out (a plain shape).
 */
export function buddyMarkup(shape: BuddyShape, color: BuddyColor, kind: BuddyFace | null = 'happy', outline = false) {
  // Faces sit a little lower in shapes that are wider at the bottom
  const y = shape === 'arch' || shape === 'peak' ? 22 : 19
  const edge = outline ? ` stroke="${BUDDY_INK}" stroke-width="1.1" stroke-linejoin="round"` : ''
  return (
    `<g fill="${BUDDY_FILLS[color]}"${edge}>${SHAPES[shape]}</g>` +
    (kind ? faceMarkup(kind, y) : '')
  )
}

/** A buddy picked from a string (a note's id, a day): the same string always gives the same one */
export function buddyFor(seed: string): { shape: BuddyShape; color: BuddyColor; face: BuddyFace } {
  let h = 2166136261
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619)
  const n = h >>> 0
  return {
    shape: BUDDY_SHAPES[n % BUDDY_SHAPES.length],
    color: SOFT_COLORS[(n >>> 8) % SOFT_COLORS.length],
    face: BUDDY_FACES[(n >>> 16) % 3],
  }
}

/** When a buddy blinks in its cycle (styles/buddies.css): picked from what it is, so buddies side by side blink at
    different moments, and each always at the same one (0 to about 6 s) */
export function blinkDelay(shape: string, color: string, face: string | null) {
  let n = 7
  for (const c of `${shape}${color}${face}`) n = (n * 31 + c.charCodeAt(0)) >>> 0
  return `${((n % 60) / 10).toFixed(1)}s`
}
