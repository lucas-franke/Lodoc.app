import { describe, expect, it } from 'vitest'
import { SETTINGS_INDEX } from './settings-index'

describe('SETTINGS_INDEX', () => {
  it("knows the group of every setting that only own themes have, so search can open it", () => {
    for (const s of SETTINGS_INDEX) if (s.own) expect(s.group, s.key).toBeDefined()
  })
  it('has every key once', () => {
    const keys = SETTINGS_INDEX.map((s) => s.key)
    expect(new Set(keys).size).toBe(keys.length)
  })
})
