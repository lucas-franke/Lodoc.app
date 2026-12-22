import { fontOf, menuFamily, RADIUS_PRESETS, TINTS, type Appearance } from '../../../src/lib/appearance'

/** What the appearance demo starts with: something none of the three themes has as it comes */
export const DEMO_MIX = { style: 'tactile', tint: 'sage', colorOn: 'both', corners: 'rounded', texture: 'none', characters: true, noteFont: 'source-serif' } as const satisfies Partial<Appearance>

/** A look as the attributes and variables its [data-look] takes, named as applyAppearance does on <html> */
export function demoAttributes(a: Appearance) {
  const tint = TINTS.find((t) => t.id === a.tint)!
  const corners = RADIUS_PRESETS.find((r) => r.id === a.corners)!
  return {
    data: {
      style: a.style,
      tint: a.tint,
      tintSurfaces: String(a.colorOn !== 'accent'),
      accent: String(a.colorOn !== 'background' && a.tint !== 'neutral'),
      corners: a.corners,
      characters: String(a.characters),
    },
    vars: `--tint-h: ${tint.hue}; --tint-c: ${tint.chroma}; --corner: ${corners.px / 16}rem; --ui-font: ${menuFamily(a.uiFont)}; --page-font: ${fontOf(a.noteFont === 'menus' ? a.uiFont : a.noteFont).family};`,
    texture: a.texture,
  }
}
