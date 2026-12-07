import { describe, expect, it } from 'vitest'
import { SHAPE_KINDS } from '@/db/schema'
import { ARROW_GAP, borderPoint, marker, straightArrow } from './geometry'
import { RELATIONS, arrowStyle, attachBox, classNameLines, drawShape, relationOf } from './shapes'
import { toBoardEdge, toFlowEdge } from './flow'

const box = { x: 0, y: 0, width: 100, height: 50 }

describe('diagram shapes', () => {
  it('draws every shape, with room for its text inside it', () => {
    for (const kind of SHAPE_KINDS) {
      const d = drawShape(kind, 160, 90)
      expect(d.body || d.solid).toBeTruthy()
      expect(d.body).not.toMatch(/NaN/)
      if (kind !== 'actor') {
        expect(d.text.x).toBeGreaterThanOrEqual(0)
        expect(d.text.x + d.text.width).toBeLessThanOrEqual(160)
      }
    }
  })

  it('lets arrows meet an ellipse or a diamond where they are drawn', () => {
    // Diagonal toward the corner: a box is met at its corner, an ellipse and a diamond further in
    const corner = { x: 1000, y: 500 }
    const rect = borderPoint(box, corner, 0)
    const ellipse = borderPoint(box, corner, 0, 'ellipse')
    const diamond = borderPoint(box, corner, 0, 'diamond')
    expect(rect.x).toBeCloseTo(100)
    expect(ellipse.x).toBeCloseTo(50 + 50 / Math.SQRT2)
    expect(diamond.x).toBeCloseTo(75)
    // Straight out to the side all three meet the same point
    expect(borderPoint(box, { x: 500, y: 25 }, ARROW_GAP, 'ellipse').x).toBeCloseTo(100 + ARROW_GAP)
    expect(borderPoint(box, { x: 500, y: 25 }, ARROW_GAP, 'diamond').x).toBeCloseTo(100 + ARROW_GAP)
  })

  it('attaches messages to a lifeline at its line, not the edge of its box', () => {
    const a = attachBox('lifeline', { x: 0, y: 0, width: 140, height: 300 })
    expect(a.x + a.width / 2).toBe(70)
    expect(a.width).toBeLessThan(5)
    expect(attachBox('rectangle', box)).toBe(box)
  })

  it('stops the line at the back of each arrow end', () => {
    const tip = { x: 100, y: 0 }
    expect(marker('none', tip, 0)).toEqual({ base: tip, marker: null })
    expect(marker('open', tip, 0).base).toEqual(tip)
    expect(marker('open', tip, 0).marker?.fill).toBe('stroke')
    expect(marker('triangle', tip, 0).base.x).toBeLessThan(100)
    expect(marker('triangle', tip, 0).marker?.fill).toBe('hollow')
    expect(marker('diamond-filled', tip, 0).marker?.fill).toBe('solid')
    expect(marker('diamond', tip, 0).base.x).toBeLessThan(marker('triangle', tip, 0).base.x)
  })

  it('draws a plain arrow as before, and a tail when asked', () => {
    const to = { x: 300, y: 0, width: 100, height: 50 }
    const plain = straightArrow(box, to)
    expect(plain.tailMarker).toBeNull()
    expect(plain.headMarker?.fill).toBe('solid')
    expect(plain.line.startsWith('M 106,25 L')).toBe(true)
    const both = straightArrow(box, to, undefined, { head: 'none', tail: 'diamond' })
    expect(both.headMarker).toBeNull()
    expect(both.tailMarker?.fill).toBe('hollow')
    // The line starts behind the diamond and runs up to the item
    const [x0, y0, x1, y1] = both.line.match(/-?[\d.]+/g)!.map(Number)
    expect(x0).toBeGreaterThan(both.start.x + 10)
    expect(y0).toBeCloseTo(25)
    expect(x1).toBeCloseTo(294)
    expect(y1).toBeCloseTo(25)
    expect(both.startLabel.x).toBeGreaterThan(both.start.x)
    expect(both.endLabel.x).toBeLessThan(both.end.x)
  })

  it('knows the UML relations by their ends and line', () => {
    expect(relationOf(arrowStyle(undefined))?.id).toBe('arrow')
    expect(relationOf(arrowStyle({ head: 'triangle', line: 'dashed' }))?.id).toBe('realization')
    expect(relationOf(arrowStyle({ head: 'circle', tail: 'open' }))).toBeUndefined()
    expect(new Set(RELATIONS.map((r) => JSON.stringify(r.style))).size).toBe(RELATIONS.length)
  })

  it('stores only what differs from a plain arrow', () => {
    const plain = { id: 'e', source: 'a', target: 'b' }
    expect(toBoardEdge(toFlowEdge(plain))).toEqual(plain)
    const uml = { ...plain, head: 'diamond-filled' as const, line: 'dashed' as const, sourceLabel: '1', targetLabel: '*' }
    expect(toBoardEdge(toFlowEdge(uml))).toEqual(uml)
    expect(toBoardEdge({ ...toFlowEdge(plain), data: { head: 'arrow', tail: 'none', line: 'solid', sourceLabel: '' } })).toEqual(plain)
  })

  it('shows «stereotype» lines of a class name small, above the name', () => {
    expect(classNameLines('<<interface>>\n Shape ')).toEqual([
      { text: '«interface»', stereotype: true },
      { text: 'Shape', stereotype: false },
    ])
    expect(classNameLines('')).toEqual([])
  })
})
