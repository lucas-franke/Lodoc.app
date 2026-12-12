import { describe, expect, it } from 'vitest'
import { fillContent, fillText, formatMoment, hasTitlePlaceholder, parseDay } from './placeholders'

const now = new Date(2026, 11, 5, 9, 7, 3) // Saturday, 5 December 2026
const filling = { title: 'Pho', now, locale: 'de' }
const text = (value: string) => [{ type: 'text', text: value, styles: {} }]

describe('fillText', () => {
  it("fills in what Obsidian's templates leave open", () => {
    expect(fillText('{{title}} {{date}} {{ time }}', filling)).toBe('Pho 2026-12-05 09:07')
    expect(fillText('{{date:DD.MM.YYYY}}, {{date:dddd}} {{time:HH:mm:ss}}', filling)).toBe('05.12.2026, Samstag 09:07:03')
    expect(fillText('{{yesterday}} | {{tomorrow}}', filling)).toBe('2026-12-04 | 2026-12-06')
  })

  it("knows Templater's plain lookups and leaves its scripts alone", () => {
    expect(fillText('<% tp.file.title %> <% tp.date.now("DD.MM.", 1) %><% tp.file.cursor() %>', filling)).toBe('Pho 06.12.')
    const script = '<%* await tp.system.prompt("x") %> <% tp.user.secret() %>'
    expect(fillText(script, filling)).toBe(script)
  })

  it('leaves other braces and $ signs as they are', () => {
    expect(fillText('{{unknown}} { a } $&', filling)).toBe('{{unknown}} { a } $&')
    expect(fillText('{{title}}', { ...filling, title: '$& costs $1' })).toBe('$& costs $1')
  })
})

describe('formatMoment', () => {
  it('writes the usual tokens, and text in brackets as it is', () => {
    expect(formatMoment(now, 'D MMMM YY [Day] DDD', 'en')).toBe('5 December 26 Day 339')
    expect(formatMoment(now, 'GGGG-[W]WW Do', 'en')).toBe('2026-W49 5th')
    expect(formatMoment(new Date(2027, 0, 1), 'GGGG-[W]WW', 'en')).toBe('2026-W53')
  })
})

describe('parseDay', () => {
  it('reads the day back from a daily note’s name', () => {
    expect(parseDay('2026-12-05', 'YYYY-MM-DD', 'de')).toBe('2026-12-05')
    expect(parseDay('2026/12/2026-12-05', 'YYYY/MM/YYYY-MM-DD', 'de')).toBe('2026-12-05')
    expect(parseDay('Samstag, 5. März 2022', 'dddd, D. MMMM YYYY', 'de')).toBe('2022-03-05')
    expect(parseDay('December 5th, 2026', 'MMMM Do, YYYY', 'de')).toBe('2026-12-05')
  })

  it('takes nothing else for a day', () => {
    for (const name of ['2026-02-30', 'Shopping', '2026-12-05 party']) expect(parseDay(name, 'YYYY-MM-DD', 'de')).toBeNull()
  })
})

describe('fillContent', () => {
  it('drops a first heading that only repeats the title, and changes nothing in the template', () => {
    const template = [
      { type: 'heading', props: { level: 1 }, content: text('{{title}}'), children: [] },
      { type: 'paragraph', content: text('From {{date}}'), children: [{ type: 'paragraph', content: text('{{title}}!'), children: [] }] },
    ]
    const before = structuredClone(template)
    expect(fillContent(template, filling)).toEqual([
      { type: 'paragraph', content: text('From 2026-12-05'), children: [{ type: 'paragraph', content: text('Pho!'), children: [] }] },
    ])
    expect(template).toEqual(before)
  })

  it('keeps a heading that says more, and leaves image data alone', () => {
    const image = { type: 'image', props: { url: 'data:{{title}}' }, children: [] }
    const heading = { type: 'heading', props: { level: 1 }, content: text('Recipe: {{title}}'), children: [] }
    expect(fillContent<unknown>([heading, image], filling)).toEqual([{ ...heading, content: text('Recipe: Pho') }, image])
  })
})

it('hasTitlePlaceholder', () => {
  expect(['{{title}}', '{{ Title }}', 'Log <% tp.file.title %>'].every(hasTitlePlaceholder)).toBe(true)
  expect(['title', '{{date}}', ''].some(hasTitlePlaceholder)).toBe(false)
})
