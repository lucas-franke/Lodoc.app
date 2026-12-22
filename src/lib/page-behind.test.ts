import { describe, expect, it } from 'vitest'
import { moved, NOTHING_BEHIND, pageAt, type Behind } from './page-behind'

const THEME = '#/theme/abc'
/** Goes through several addresses, one after the other */
const walk = (...hashes: string[]) => hashes.slice(1).reduce<Behind>((b, to, i) => moved(b, hashes[i], to), NOTHING_BEHIND)

describe('the page under Settings', () => {
  it('stays the one Settings was opened from, through its sections', () => {
    const b = walk('#/note/a', '#/settings', '#/settings/backup')
    expect(pageAt('#/settings/backup', b)).toBe('#/note/a')
    expect(b.entry).toEqual({ depth: 2, from: '#/note/a' })
  })
  it('is the page itself elsewhere, and the overview after opening Lodoc in Settings', () => {
    expect(pageAt('#/note/a', NOTHING_BEHIND)).toBe('#/note/a')
    expect(pageAt('#/settings/about', NOTHING_BEHIND)).toBe('')
    expect(pageAt('#/settingsfoo', NOTHING_BEHIND)).toBe('#/settingsfoo')
  })
  it('comes from the history entry when going back to Settings', () => {
    const b = moved(walk('#/note/a', '#/settings', '#/note/b'), '#/note/b', '#/settings', { depth: 1, from: '#/note/a' })
    expect(pageAt('#/settings', b)).toBe('#/note/a')
    expect(b.entry?.depth).toBe(1)
  })
  it('has no known way back when Lodoc was opened in Settings', () => {
    expect(walk('#/settings', '#/settings/about').entry?.depth).toBeNull()
  })
})

describe('Activity', () => {
  it('leads back to the page before it, also when it was opened from Settings', () => {
    expect(walk('#/note/a', '#/settings', '#/activity').activity).toBe('#/note/a')
  })
  it('keeps where it leads while Settings is open over it, and between its tabs', () => {
    expect(walk('#/note/a', '#/activity', '#/activity/trash', '#/settings', '#/activity/trash').activity).toBe('#/note/a')
  })
})

describe("a shared theme's link", () => {
  it('keeps the page it was opened over, and Settings opens over that one', () => {
    const asked = walk('#/note/a', THEME)
    expect(pageAt(THEME, asked)).toBe('#/note/a')
    const b = moved(asked, THEME, '#/settings/appearance')
    expect(pageAt('#/settings/appearance', b)).toBe('#/note/a')
    expect(b.entry?.depth).toBe(1)
  })
  it('opened over Settings, counts the step', () => {
    const b = walk('#/note/a', '#/settings', THEME, '#/settings/appearance')
    expect(b.entry).toEqual({ depth: 2, from: '#/note/a' })
  })
  it('opened first, has no page to go back to', () => {
    const b = walk(THEME, '#/settings/appearance')
    expect(b.entry).toEqual({ depth: null, from: '' })
  })
})
