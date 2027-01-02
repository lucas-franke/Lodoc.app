import { describe, expect, it } from 'vitest'
import {
  addTheme,
  changeLook,
  cleanName,
  DEFAULT_APPEARANCE,
  deleteTheme,
  ownThemeOf,
  parseAppearance,
  randomAppearance,
  renameTheme,
  resetAll,
  resetSection,
  restoreTheme,
  sameLook,
  themeOf,
  themeValues,
  withTheme,
  type Appearance,
} from './appearance'

// Changed corners make an older look an own theme, so its colours stay as they were saved
const sharp = { corners: 'sharp' }

describe('where the tint shows (colorOn)', () => {
  it('is on the accent by default, and on both for a look saved before there was a choice', () => {
    expect(DEFAULT_APPEARANCE.colorOn).toBe('accent')
    expect(parseAppearance({ style: 'friendly', ...sharp }).colorOn).toBe('both')
  })

  it('turns the old tinted text into the accent', () => {
    expect(parseAppearance({ style: 'quiet', tint: 'sky', tintOn: 'text' }).colorOn).toBe('accent')
    expect(parseAppearance({ style: 'friendly', tintOn: 'both', ...sharp }).colorOn).toBe('both')
  })

  it("keeps Friendly's and Tactile's buttons in the tint (they always took it), and Quiet's grey", () => {
    expect(parseAppearance({ style: 'friendly', tintOn: 'background', ...sharp }).colorOn).toBe('both')
    expect(parseAppearance({ style: 'tactile', tintOn: 'background', ...sharp }).colorOn).toBe('both')
    expect(parseAppearance({ style: 'quiet', tint: 'sky', tintOn: 'background' }).colorOn).toBe('background')
  })

  it('turns Sand into Orange, and an older Tactile look without a tint into Orange (its signal was orange)', () => {
    expect(parseAppearance({ style: 'quiet', tint: 'sand', colorOn: 'both' }).tint).toBe('orange')
    expect(parseAppearance({ style: 'tactile', tint: 'neutral', tintOn: 'background' }).tint).toBe('orange')
    expect(parseAppearance({ style: 'tactile', tint: 'neutral', colorOn: 'both' }).tint).toBe('neutral')
  })

  it('leaves a new choice alone, and drops the old key', () => {
    const a = parseAppearance({ style: 'friendly', colorOn: 'background', tintOn: 'both' })
    expect(a.colorOn).toBe('background')
    expect('tintOn' in a).toBe(false)
  })
})

describe('looks saved before there were own themes', () => {
  const old = { gradient: true, pageFont: 'sans', textSize: 'm', sidebar: 'connected', texture: 'none', textureStrength: 50, uiGrain: false, uiGrainStrength: 50, contrast: 'system', motion: 'system' }
  const friendly = { ...old, style: 'friendly', tint: 'periwinkle', corners: 'round', colorOn: 'both' }
  const tactile = { ...old, style: 'tactile', tint: 'orange', corners: 'rounded', colorOn: 'accent' }
  const quiet = { ...old, style: 'quiet', tint: 'neutral', corners: 'rounded', colorOn: 'both' }

  it('become the theme as it is today where nothing was changed', () => {
    expect(parseAppearance(friendly)).toEqual(DEFAULT_APPEARANCE)
    expect(parseAppearance(tactile)).toEqual(withTheme(DEFAULT_APPEARANCE, 'tactile'))
    expect(parseAppearance(quiet)).toEqual(withTheme(DEFAULT_APPEARANCE, 'quiet'))
  })

  it('keep their tint, text and sidebar without becoming an own theme', () => {
    const a = parseAppearance({ ...friendly, tint: 'sage', textSize: 'l', pageFont: 'serif', sidebar: 'floating' })
    expect(themeOf(a)).toBe('friendly')
    expect([a.tint, a.textSize, a.pageFont, a.sidebar]).toEqual(['sage', 'default', 'serif', 'floating'])
  })

  it('become an own theme, looking the same, where something was changed', () => {
    for (const change of [{ texture: 'dots' }, { gradient: false }, { corners: 'sharp' }, { colorOn: 'background' }]) {
      const a = parseAppearance({ ...friendly, ...change })
      const { uiGrain: _, uiGrainStrength: __, textSize: ___, ...shown } = { ...friendly, ...change }
      expect(a).toMatchObject({ ...shown, characters: true, uiFont: 'google-sans', noteFont: 'menus' })
      expect(a.ownThemes).toHaveLength(1)
      expect(ownThemeOf(a)).toMatchObject({ name: 'My theme', ...change })
    }
    expect(parseAppearance({ ...quiet, texture: 'paper', pageFont: 'serif' })).toMatchObject({ characters: false, uiFont: 'geist', noteFont: 'source-serif' })
  })

  it('stay ready-made for what never showed', () => {
    expect(themeOf(parseAppearance({ ...tactile, gradient: false }))).toBe('tactile')
    expect(themeOf(parseAppearance({ ...quiet, texture: 'shapes' }))).toBe('quiet')
    expect(themeOf(parseAppearance({ ...quiet, colorOn: 'accent' }))).toBe('quiet')
    expect(themeOf(parseAppearance({ ...friendly, textureStrength: 80, uiGrainStrength: 20 }))).toBe('friendly')
  })

  it('from before there were styles become Friendly', () => {
    const a = parseAppearance({ tint: 'sky', corners: 'sharp', gradient: false, textSize: 'xl' })
    expect(a).toEqual({ ...DEFAULT_APPEARANCE, textSize: 'large' })
  })

  it('from the short time with one Custom theme keep it, in use or not', () => {
    const custom = { style: 'tactile', tint: 'sage', corners: 'sharp', colorOn: 'both', gradient: true, texture: 'dots', characters: true }
    const on = parseAppearance({ ...old, ...custom, custom: true, ownTheme: null, pageFont: 'serif' })
    expect(on.own).toBe(on.ownThemes[0].id)
    expect(on).toMatchObject({ ...custom, uiFont: 'plex', noteFont: 'source-serif' })
    const off = parseAppearance({ ...old, style: 'quiet', tint: 'rose', custom: false, ownTheme: custom })
    expect([themeOf(off), off.tint, off.corners]).toEqual(['quiet', 'rose', 'sharp'])
    expect(off.ownThemes).toMatchObject([{ name: 'My theme', ...custom, uiFont: 'plex', noteFont: 'menus' }])
  })
})

describe('textures and grain saved up to 0.9', () => {
  const own = (values: object) => ({ id: 'a', name: 'Evening', ...themeValues(DEFAULT_APPEARANCE), uiGrain: false, uiGrainStrength: 50, ...values })
  const inUse = (values: object) => parseAppearance({ ...DEFAULT_APPEARANCE, ...own(values), own: 'a', ownThemes: [own(values)] })

  it('Paper becomes Laid paper, as strong as it was', () => {
    expect(inUse({ texture: 'paper', textureStrength: 80 })).toMatchObject({ own: 'a', texture: 'laid', textureStrength: 80 })
  })

  it('the grain becomes the texture, as strong as it was, but only where there was none', () => {
    const a = inUse({ textureStrength: 80, uiGrain: true, uiGrainStrength: 20 })
    expect(a).toMatchObject({ texture: 'grain', textureStrength: 20 })
    expect('uiGrain' in a || 'uiGrain' in a.ownThemes[0]).toBe(false)
    expect(inUse({ texture: 'dots', textureStrength: 80, uiGrain: true })).toMatchObject({ texture: 'dots', textureStrength: 80 })
    expect(inUse({ texture: 'paper', uiGrain: true }).texture).toBe('laid')
    expect(inUse({ uiGrain: false }).texture).toBe('none')
  })

  it('own themes that are not in use change too', () => {
    const a = parseAppearance({ ...DEFAULT_APPEARANCE, ownThemes: [own({ texture: 'paper' }), own({ id: 'b', uiGrain: true })] })
    expect([themeOf(a), ...a.ownThemes.map((t) => t.texture)]).toEqual(['friendly', 'laid', 'grain'])
  })

  it('Tactile gets its grain, own themes with its buttons do not', () => {
    const before = { ...withTheme(DEFAULT_APPEARANCE, 'tactile'), texture: 'none', textureStrength: 50, tint: 'sage' }
    expect(parseAppearance(before)).toEqual({ ...withTheme(DEFAULT_APPEARANCE, 'tactile'), tint: 'sage' })
    expect(inUse({ style: 'tactile' })).toMatchObject({ style: 'tactile', texture: 'none' })
  })

  it('from before there were own themes, the grain makes a look an own theme, and hidden Shapes do not keep it away', () => {
    const quiet = { style: 'quiet', tint: 'neutral', corners: 'rounded', colorOn: 'both', gradient: true, uiGrain: true, uiGrainStrength: 70 }
    for (const texture of ['none', 'shapes', 'linen']) expect(parseAppearance({ ...quiet, texture })).toMatchObject({ style: 'quiet', texture: 'grain', textureStrength: 70, ownThemes: [{ texture: 'grain' }] })
    expect(parseAppearance({ ...quiet, texture: 'shapes', uiGrain: false })).toEqual(withTheme(DEFAULT_APPEARANCE, 'quiet'))
  })
})

describe('text sizes saved up to 0.9', () => {
  const sizeOf = (textSize: unknown) => parseAppearance({ ...DEFAULT_APPEARANCE, textSize }).textSize

  it('Small and Default grow a step, Large is the default now, Larger is Large', () => {
    expect(['s', 'm', 'l', 'xl'].map(sizeOf)).toEqual(['small', 'default', 'default', 'large'])
  })

  it('a size chosen since then stays, also after saving it again', () => {
    for (const size of ['small', 'default', 'large'] as const)
      expect(parseAppearance(JSON.parse(JSON.stringify(parseAppearance({ ...DEFAULT_APPEARANCE, textSize: size })))).textSize).toBe(size)
  })

  it('anything else is the default', () => {
    expect(['huge', 'toString', 3, null].map(sizeOf)).toEqual(['default', 'default', 'default', 'default'])
    expect(parseAppearance({}).textSize).toBe('default')
  })
})

describe('ready-made themes', () => {
  it('come as they were made to be, whatever was changed before, and leave text alone', () => {
    const own = changeLook(addTheme({ ...DEFAULT_APPEARANCE, textSize: 'large' }), { corners: 'sharp', texture: 'dots', tint: 'sage', uiFont: 'geist-mono' })
    const tactile = withTheme(own, 'tactile')
    expect(tactile).toMatchObject({ own: null, tint: 'orange', corners: 'rounded', colorOn: 'accent', texture: 'grain', characters: false, uiFont: 'plex', textSize: 'large' })
    expect(withTheme(tactile, 'quiet')).toMatchObject({ tint: 'neutral', corners: 'sharp', colorOn: 'both', texture: 'none', textureStrength: 50 })
  })

  it('keep only their tint when saved', () => {
    expect(parseAppearance({ ...DEFAULT_APPEARANCE, tint: 'rose', corners: 'sharp', texture: 'dots' })).toEqual({ ...DEFAULT_APPEARANCE, tint: 'rose' })
  })
})

describe('own themes', () => {
  const sage: Appearance = { ...DEFAULT_APPEARANCE, tint: 'sage', pageFont: 'serif', textSize: 'large' }

  it('start as the look before them, fonts included', () => {
    const a = addTheme(sage)
    expect(a).toMatchObject({ ...themeValues(sage), noteFont: 'source-serif', textSize: 'large' })
    expect(a.own).toBe(a.ownThemes[0].id)
  })

  it('take on changes only while in use', () => {
    let a = changeLook(addTheme(sage), { corners: 'sharp' })
    const first = a.own!
    a = changeLook(addTheme(a), { corners: 'round', texture: 'dots' })
    expect(a.ownThemes.map((t) => [t.name, t.corners, t.texture])).toEqual([['My theme', 'sharp', 'none'], ['My theme 2', 'round', 'dots']])
    a = changeLook(withTheme(a, 'quiet'), { tint: 'rose' })
    expect(a.ownThemes.map((t) => t.tint)).toEqual(['sage', 'sage'])
    expect(withTheme(a, first)).toMatchObject({ corners: 'sharp', texture: 'none', tint: 'sage' })
  })

  it('survive a reload and Reset all', () => {
    const a = withTheme(changeLook(addTheme(sage), { corners: 'sharp' }), 'tactile')
    expect(parseAppearance(JSON.parse(JSON.stringify(a)))).toEqual(a)
    const inUse = withTheme(a, a.ownThemes[0].id)
    expect(parseAppearance(JSON.parse(JSON.stringify(inUse)))).toEqual(inUse)
    expect(resetAll(inUse)).toEqual({ ...DEFAULT_APPEARANCE, ownThemes: a.ownThemes })
  })

  it('fall back to the ready-made theme when the one in use is gone', () => {
    expect(themeOf(parseAppearance({ ...DEFAULT_APPEARANCE, style: 'quiet', own: 'gone' }))).toBe('quiet')
    expect(parseAppearance({ ...DEFAULT_APPEARANCE, ownThemes: 'broken' }).ownThemes).toEqual([])
  })

  it('can be renamed, and names stay short, on one line and apart', () => {
    let a = addTheme(sage, undefined, 'Evening')
    a = addTheme(a, undefined, 'Evening')
    expect(a.ownThemes.map((t) => t.name)).toEqual(['Evening', 'Evening 2'])
    expect(renameTheme(a, a.own!, '  Night\n shift ').ownThemes[1].name).toBe('Night shift')
    expect(renameTheme(a, a.own!, '   ').ownThemes[1].name).toBe('Evening 2')
    expect(cleanName('x'.repeat(200))).toHaveLength(40)
    expect(cleanName('a\u202eb')).toBe('a b')
  })

  it('come back in their place after deleting', () => {
    let a = addTheme(addTheme(addTheme(sage)))
    a = changeLook(withTheme(a, a.ownThemes[1].id), { style: 'tactile', corners: 'sharp' })
    const theme = ownThemeOf(a)!
    const gone = deleteTheme(a, theme.id)
    expect([themeOf(gone), gone.corners, gone.ownThemes.length]).toEqual(['tactile', 'rounded', 2])
    expect(restoreTheme(gone, theme, 1)).toEqual(a)
    // One that wasn't in use comes back without taking over
    const other = restoreTheme(gone, theme, 1, false)
    expect(other.ownThemes).toEqual(a.ownThemes)
    expect(other.own).toBe(gone.own)
  })

  it('Reset keeps the buttons and takes the rest from them, the tint too', () => {
    const a = resetSection(changeLook(addTheme(sage), { style: 'tactile', corners: 'sharp', texture: 'dots', uiFont: 'geist-mono' }), 'own')
    expect(a).toMatchObject({ style: 'tactile', tint: 'orange', colorOn: 'accent', corners: 'rounded', texture: 'grain', characters: false, uiFont: 'plex', noteFont: 'menus', textSize: 'large' })
    expect(ownThemeOf(a)!.corners).toBe('rounded')
  })

  it('Randomize changes the theme in use and nothing else', () => {
    const own = addTheme({ ...sage, sidebar: 'floating' })
    for (let i = 0; i < 50; i++) {
      const a = randomAppearance(own)
      expect(a).toMatchObject({ own: own.own, textSize: 'large', sidebar: 'floating' })
      expect(sameLook(a, own)).toBe(false)
      expect(ownThemeOf(a)).toMatchObject(themeValues(a))
    }
    const plain = Array.from({ length: 1000 }, () => randomAppearance(own)).filter((a) => a.texture === 'none').length
    expect(plain).toBeGreaterThan(400)
    expect(plain).toBeLessThan(600)
  })
})
