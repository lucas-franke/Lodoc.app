import { describe, expect, it } from 'vitest'
import { DEFAULT_APPEARANCE, themeValues, type ThemeValues } from './appearance'
import { decodeTheme, encodeTheme } from './theme-link'

const values: ThemeValues = { ...themeValues(DEFAULT_APPEARANCE), style: 'tactile', tint: 'sage', corners: 'sharp', texture: 'dots', textureStrength: 80, characters: true, uiFont: 'geist-mono', noteFont: 'source-serif' }
const code = (json: unknown) => '1.' + btoa(typeof json === 'string' ? json : JSON.stringify(json)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')

describe('a theme as a link', () => {
  it('comes back as it was sent, whatever is in its name', () => {
    for (const name of ['Evening', 'Früh am Morgen ☕', '夜 & <b>day</b>', 'x'.repeat(40), '🌙'.repeat(40)]) {
      const sent = encodeTheme({ name, values })
      expect(sent).toMatch(/^1\.[\w-]+$/)
      expect(decodeTheme(sent)).toEqual({ name, values })
    }
  })

  it('is short', () => {
    expect(encodeTheme({ name: 'Evening', values }).length).toBeLessThan(260)
  })

  it('is refused when it is broken, too long, from a newer version or something else', () => {
    const sent = encodeTheme({ name: 'Evening', values })
    for (const bad of ['', '1.', '1.%%%', sent.slice(0, -9), sent.slice(1), '2' + sent.slice(1), code('null'), code('[]'), code('"s"'), code({ n: 'No style' }), '1.' + 'A'.repeat(5000)]) expect(decodeTheme(bad)).toBeNull()
  })

  it('still reads the grain and the Paper of links from up to 0.9, and writes neither', () => {
    const before = { n: 'Evening', s: 'quiet', x: 'none', xs: 50, r: true, rs: 30 }
    expect(decodeTheme(code(before))!.values).toMatchObject({ texture: 'grain', textureStrength: 30 })
    expect(decodeTheme(code({ ...before, x: 'paper', r: false }))!.values).toMatchObject({ texture: 'laid', textureStrength: 50 })
    expect(Object.keys(JSON.parse(atob(encodeTheme({ name: 'Evening', values }).slice(2))))).not.toContain('r')
  })

  it('takes defaults for values it does not know, and nothing beside them', () => {
    const theme = decodeTheme(code({ n: '  a\n\u0007b ', s: 'quiet', t: 'url(evil)', xs: 9999, f: { x: 1 }, __proto__: { y: 1 }, own: 'x', textSize: 'xl' }))!
    expect(theme.name).toBe('a b')
    expect(theme.values).toMatchObject({ style: 'quiet', tint: 'periwinkle', textureStrength: 50, uiFont: 'google-sans' })
    expect(Object.keys(theme.values).sort()).toEqual(Object.keys(values).sort())
  })
})
