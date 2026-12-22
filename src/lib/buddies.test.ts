import { describe, expect, it } from 'vitest'
import { TINTS } from './appearance-options'
import { buddyFor, buddyMarkup, BUDDY_FACES, faceMarkup, TINT_FACES } from './buddies'

describe('faces', () => {
  it('gives every tint a face of its own', () => {
    const faces = TINTS.map((t) => TINT_FACES[t.id])
    expect(faces.every((f) => BUDDY_FACES.includes(f))).toBe(true)
    expect(new Set(faces).size).toBe(TINTS.length)
  })
  it('draws each one differently', () => {
    expect(new Set(BUDDY_FACES.map((f) => faceMarkup(f))).size).toBe(BUDDY_FACES.length)
    expect(buddyMarkup('dot', 'sky', 'laugh')).toContain(faceMarkup('laugh'))
  })
})

it('keeps the buddies that notes and days already have', () => {
  expect(['a', 'note-1', '2026-12-22'].map(buddyFor)).toMatchInlineSnapshot(`
    [
      {
        "color": "rose",
        "face": "happy",
        "shape": "peak",
      },
      {
        "color": "lilac",
        "face": "glad",
        "shape": "puff",
      },
      {
        "color": "butter",
        "face": "glad",
        "shape": "puff",
      },
    ]
  `)
})
