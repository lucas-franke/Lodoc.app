import { describe, expect, it } from 'vitest'
import { boardEdgeSchema, boardNodeSchema } from './board-schema'

const base = { id: 'n', x: 0, y: 0, width: 100, height: 100 }

describe('board item schema', () => {
  it('reads every kind of item', () => {
    for (const node of [
      { ...base, type: 'note', noteId: 'x', view: 'title', restoreHeight: 240 },
      { ...base, type: 'text', text: 'Hi', size: 'l' },
      { ...base, type: 'image', assetId: 'a', style: 'polaroid', alt: 'A' },
      { ...base, type: 'sticky', text: 'Hi', color: 'mint' },
      { ...base, type: 'frame', title: 'F', color: 'sky' },
      { ...base, type: 'frame', title: 'Before colours' },
      { ...base, type: 'shape', shape: 'diamond', text: 'Paid?', color: 'peach' },
      { ...base, type: 'shape', shape: 'lifeline', text: ':Server' },
      { ...base, type: 'class', name: '<<interface>>\nShape', attributes: '', methods: '+ area(): number' },
    ]) {
      expect(boardNodeSchema.parse(node)).toEqual(node)
    }
  })

  it('drops a colour or shape it does not know instead of failing', () => {
    expect((boardNodeSchema.parse({ ...base, type: 'frame', title: 'F', color: 'plaid' }) as { color?: string }).color).toBeUndefined()
    expect(boardNodeSchema.parse({ ...base, type: 'sticky', text: '', color: 'plaid' })).toMatchObject({ color: 'butter' })
    expect(boardEdgeSchema.parse({ id: 'e', source: 'a', target: 'b', shape: 'zigzag' }).shape).toBeUndefined()
    expect(boardEdgeSchema.parse({ id: 'e', source: 'a', target: 'b', shape: 'curved' }).shape).toBe('curved')
  })

  it('refuses items of unknown kinds', () => {
    expect(boardNodeSchema.safeParse({ ...base, type: 'hologram' }).success).toBe(false)
  })

  it('reads a shape from a newer version as a rectangle', () => {
    expect(boardNodeSchema.parse({ ...base, type: 'shape', shape: 'starburst', text: 'New' })).toMatchObject({ shape: 'rectangle', text: 'New' })
  })

  it('reads arrow ends, line and end labels, and drops ones it does not know', () => {
    const edge = { id: 'e', source: 'a', target: 'b', head: 'triangle', tail: 'diamond-filled', line: 'dashed', sourceLabel: '1', targetLabel: '0..*' }
    expect(boardEdgeSchema.parse(edge)).toEqual(edge)
    const odd = boardEdgeSchema.parse({ id: 'e', source: 'a', target: 'b', head: 'harpoon', line: 'wavy' })
    expect(odd.head).toBeUndefined()
    expect(odd.line).toBeUndefined()
  })
})
