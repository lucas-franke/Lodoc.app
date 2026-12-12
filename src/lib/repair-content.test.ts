import { expect, it } from 'vitest'
import { repairContent } from './repair-content'

const link = { type: 'noteLink', props: { noteId: 'x', title: 'Pho' } }
const code = (...content: unknown[]) => ({ type: 'codeBlock', props: {}, content, children: [] })
const para = (content: unknown[], children: unknown[] = []) => ({ type: 'paragraph', props: {}, content, children })
const text = (t: string) => ({ type: 'text', text: t, styles: {} })

it('turns note links in code back into text, nested ones too', () => {
  const fixed = code(text('if '), text('[[Pho]]'))
  expect(repairContent([para([link]), code(text('if '), link), para([], [code(text('if '), link)])] as never)).toEqual([para([link]), fixed, para([], [fixed])])
})

it('gives everything else back as it is', () => {
  const content = [para([text('a'), link], [para([link])]), code(text('b'))] as never
  expect(repairContent(content)).toBe(content)
})
