import { describe, expect, it } from 'vitest'
import { editAction, EDIT_STRETCH } from './activity'
import { guessDevice } from './device'

describe('guessDevice', () => {
  it('names browser and system, and tells phones and tablets apart', () => {
    expect(guessDevice('Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0')).toEqual({ name: 'Firefox on Windows', type: 'desktop' })
    expect(guessDevice('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0').name).toBe('Edge on Windows')
    expect(guessDevice('Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1')).toEqual({ name: 'Safari on iPhone', type: 'phone' })
    expect(guessDevice('Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36')).toEqual({ name: 'Chrome on Android', type: 'phone' })
    expect(guessDevice('Mozilla/5.0 (Linux; Android 14; SM-X710) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36').type).toBe('tablet')
    const mac = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15'
    expect(guessDevice(mac)).toEqual({ name: 'Safari on Mac', type: 'desktop' })
    // An iPad asking for the desktop site
    expect(guessDevice(mac, 5)).toEqual({ name: 'Safari on iPad', type: 'tablet' })
  })
})

describe('editAction', () => {
  const now = 10_000_000
  const line = (text: string, at: number, device = 'a') => ({ kind: 'change' as const, text, at, device: { id: device, name: 'A', type: 'desktop' as const } })
  it('keeps one "Edited" line per stretch of work on one device', () => {
    expect(editAction(undefined, 'a', now)).toBe('add')
    expect(editAction(line('Edited', now - 10_000), 'a', now)).toBe('skip')
    expect(editAction(line('Edited', now - 120_000), 'a', now)).toBe('bump')
    expect(editAction(line('Edited', now - EDIT_STRETCH - 1), 'a', now)).toBe('add')
    // Another device's edit, or something else that happened since, starts a new line
    expect(editAction(line('Edited', now - 10_000, 'b'), 'a', now)).toBe('add')
    expect(editAction(line('Moved to "Work"', now - 10_000), 'a', now)).toBe('add')
    // Typing into a note just made is part of making it
    expect(editAction(line('Created', now - 10_000), 'a', now)).toBe('skip')
  })
})
