import { afterEach, describe, expect, it } from 'vitest'
import { DATE_FORMATS, DEFAULT_EDITOR_SETTINGS, parseEditorSettings, updateEditorSettings } from './editor-settings'
import { formatDate, formatDateTime, formatLongDate, formatRelative, formatTime } from './format'

const day = new Date(2027, 0, 2, 18, 5)
afterEach(() => updateEditorSettings(DEFAULT_EDITOR_SETTINGS))

describe('dates and times', () => {
  it('writes a day in every format', () => {
    expect(DATE_FORMATS.map((f) => formatDate(day, f))).toEqual(['2 Jan 2027', 'Jan 2, 2027', '02.01.2027', '02/01/2027', '01/02/2027', '2027-01-02'])
  })
  it('writes the time on both clocks, also at midnight and noon', () => {
    const at = (h: number) => new Date(2027, 0, 2, h, 5)
    expect([0, 9, 12, 18].map((h) => formatTime(at(h), '24'))).toEqual(['00:05', '09:05', '12:05', '18:05'])
    expect([0, 9, 12, 18].map((h) => formatTime(at(h), '12'))).toEqual(['12:05 AM', '9:05 AM', '12:05 PM', '6:05 PM'])
  })
  it('follows the setting everywhere, and the long date only in its order', () => {
    expect(formatDateTime(day)).toBe('2 Jan 2027, 18:05')
    updateEditorSettings({ dateFormat: 'MM/DD/YYYY', clock: '12' })
    expect(formatDateTime(day)).toBe('01/02/2027, 6:05 PM')
    expect(formatRelative(day.getTime(), new Date(2027, 1, 2).getTime())).toBe('01/02/2027')
    expect(formatLongDate(day)).toBe('Saturday, January 2, 2027')
    updateEditorSettings({ dateFormat: 'DD.MM.YYYY' })
    expect(formatLongDate(day)).toBe('Saturday, 2 January 2027')
  })
})

describe('saved editor settings', () => {
  it('keeps what it knows and takes the default for the rest', () => {
    expect(parseEditorSettings({ dateFormat: 'YY', clock: '12', arrows: 'no', other: 1 })).toEqual({ ...DEFAULT_EDITOR_SETTINGS, clock: '12' })
    for (const nothing of [null, 'x', undefined]) expect(parseEditorSettings(nothing)).toEqual(DEFAULT_EDITOR_SETTINGS)
  })
})
