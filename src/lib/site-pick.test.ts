import { describe, expect, it } from 'vitest'
import { parseSitePick, pickForNewLodoc, SITE_PICK_KEY } from './site-pick'

const storage = (items: Record<string, string>) => {
  const keys = Object.keys(items)
  return { length: keys.length, key: (i: number) => keys[i] ?? null, getItem: (k: string) => items[k] ?? null }
}
const picked = { [SITE_PICK_KEY]: '{"style":"tactile","tint":"sage"}' }

describe('the theme picked on the website', () => {
  it('is read back, with the theme’s own tint for an unknown one', () => {
    expect(parseSitePick('{"style":"tactile","tint":"sage"}')).toEqual({ style: 'tactile', tint: 'sage' })
    expect(parseSitePick('{"style":"tactile","tint":"plaid"}')).toEqual({ style: 'tactile', tint: 'orange' })
  })

  it('is nothing when missing, unknown or broken', () => {
    for (const saved of [null, 'null', '{', '"quiet"', '{"style":"custom"}', '{}']) expect(parseSitePick(saved)).toBeNull()
  })

  it('is taken over by a new Lodoc only', () => {
    expect(pickForNewLodoc(storage({ ...picked, theme: 'dark' }))).toEqual({ style: 'tactile', tint: 'sage' })
    expect(pickForNewLodoc(storage({ theme: 'dark' }))).toBeNull()
    expect(pickForNewLodoc(storage({ ...picked, 'localnotes:appearance': '{"style":"quiet"}' }))).toBeNull()
    // Used before, the look never changed
    expect(pickForNewLodoc(storage({ ...picked, 'localnotes:lastNote': 'abc' }))).toBeNull()
  })
})
