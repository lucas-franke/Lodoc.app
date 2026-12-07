// Plain geometry for the board: boxes, where arrows leave them, straight and curved arrows. No React, no React Flow,
// so the board's thumbnail (BoardMapView) and the unit tests can use it too.

export interface Point {
  x: number
  y: number
}

/** A box in canvas coordinates */
export interface Rect {
  x: number
  y: number
  width: number
  height: number
}

export const center = (r: Rect): Point => ({ x: r.x + r.width / 2, y: r.y + r.height / 2 })

/** The smallest box around all of them (empty list: a zero box at 0,0) */
export function bounds(rects: Rect[]): Rect {
  if (!rects.length) return { x: 0, y: 0, width: 0, height: 0 }
  const left = Math.min(...rects.map((r) => r.x))
  const top = Math.min(...rects.map((r) => r.y))
  const right = Math.max(...rects.map((r) => r.x + r.width))
  const bottom = Math.max(...rects.map((r) => r.y + r.height))
  return { x: left, y: top, width: right - left, height: bottom - top }
}

/** Whether `inner` lies completely inside `outer` */
export const contains = (outer: Rect, inner: Rect) =>
  inner.x >= outer.x && inner.y >= outer.y && inner.x + inner.width <= outer.x + outer.width && inner.y + inner.height <= outer.y + outer.height

/** Space between an arrow's ends and the items it connects */
export const ARROW_GAP = 6
/** Length of an arrowhead */
export const ARROW_HEAD = 9

/** The outline an arrow attaches to: the item's box, or the ellipse or diamond drawn inside it */
export type Outline = 'rect' | 'ellipse' | 'diamond'

/** Where the line from the middle of `box` toward `toward` leaves the box (or the outline in it), plus the gap */
export function borderPoint(box: Rect, toward: Point, gap = ARROW_GAP, outline: Outline = 'rect'): Point {
  const c = center(box)
  const dx = toward.x - c.x
  const dy = toward.y - c.y
  if (!dx && !dy) return c
  const a = box.width / 2
  const b = box.height / 2
  const reach =
    outline === 'ellipse'
      ? 1 / Math.hypot(dx / a, dy / b)
      : outline === 'diamond'
        ? 1 / (Math.abs(dx) / a + Math.abs(dy) / b)
        : Math.min(a / Math.abs(dx), b / Math.abs(dy))
  const scale = reach + gap / Math.hypot(dx, dy)
  return { x: c.x + dx * scale, y: c.y + dy * scale }
}

/** One end of an arrow, drawn: its path, and whether it is filled with the line's colour, hollow, or only a stroke */
export interface Marker {
  d: string
  fill: 'solid' | 'hollow' | 'stroke'
}

export interface ArrowPath {
  /** The line, from the base of the tail to the base of the head (so its ends don't poke through the markers) */
  line: string
  /** The head's path (a filled triangle for the usual arrow; empty when the end has none) */
  head: string
  /** The head and tail as drawn; null for an end without one */
  headMarker: Marker | null
  tailMarker: Marker | null
  start: Point
  end: Point
  /** Where the label sits: on the line, halfway */
  label: Point
  /** Where the small labels at the ends sit (a UML multiplicity): beside the line, just off each item */
  startLabel: Point
  endLabel: Point
}

export interface ArrowEnds {
  /** The end at the target; default 'arrow' */
  head?: ArrowHead
  /** The end at the source; default 'none' */
  tail?: ArrowHead
  fromOutline?: Outline
  toOutline?: Outline
}

/** The ends an arrow can have (the same list as ARROW_HEADS in db/schema.ts; geometry stays free of app imports) */
export type ArrowHead = 'arrow' | 'open' | 'triangle' | 'diamond' | 'diamond-filled' | 'circle' | 'none'

const pt = (p: Point) => `${p.x},${p.y}`

/**
 * The marker of an arrow end with its tip at `tip`, pointing along `angle` (the direction the line runs into the item),
 * and the point where the line has to stop so it meets the marker's back.
 */
export function marker(kind: ArrowHead, tip: Point, angle: number, size = ARROW_HEAD): { base: Point; marker: Marker | null } {
  const back = (length: number) => ({ x: tip.x - Math.cos(angle) * length, y: tip.y - Math.sin(angle) * length })
  const beside = (from: Point, width: number, sign: number) => {
    const a = angle + (sign * Math.PI) / 2
    return { x: from.x + Math.cos(a) * width, y: from.y + Math.sin(a) * width }
  }
  switch (kind) {
    case 'none':
      return { base: tip, marker: null }
    case 'arrow': {
      const base = back(size)
      return { base, marker: { d: `M ${pt(tip)} L ${pt(beside(base, size / 2, 1))} L ${pt(beside(base, size / 2, -1))} Z`, fill: 'solid' } }
    }
    case 'open': {
      const wing = back(size * 1.2)
      // The line runs right up to the tip: the V has no back
      return { base: tip, marker: { d: `M ${pt(beside(wing, size * 0.6, 1))} L ${pt(tip)} L ${pt(beside(wing, size * 0.6, -1))}`, fill: 'stroke' } }
    }
    case 'triangle': {
      const base = back(size * 1.4)
      return { base, marker: { d: `M ${pt(tip)} L ${pt(beside(base, size * 0.75, 1))} L ${pt(beside(base, size * 0.75, -1))} Z`, fill: 'hollow' } }
    }
    case 'diamond':
    case 'diamond-filled': {
      const middle = back(size * 0.9)
      const base = back(size * 1.8)
      return {
        base,
        marker: {
          d: `M ${pt(tip)} L ${pt(beside(middle, size * 0.6, 1))} L ${pt(base)} L ${pt(beside(middle, size * 0.6, -1))} Z`,
          fill: kind === 'diamond' ? 'hollow' : 'solid',
        },
      }
    }
    case 'circle': {
      const r = size * 0.45
      const c = back(r)
      const base = back(r * 2)
      return { base, marker: { d: `M ${c.x - r},${c.y} a ${r},${r} 0 1 0 ${r * 2},0 a ${r},${r} 0 1 0 ${-r * 2},0 Z`, fill: 'hollow' } }
    }
  }
}

/** A point beside an arrow's end: `along` from the end toward the line's direction, `aside` off to its left */
function besideEnd(end: Point, toward: Point, along = 16, aside = 12): Point {
  const dx = toward.x - end.x
  const dy = toward.y - end.y
  const length = Math.hypot(dx, dy) || 1
  const ux = dx / length
  const uy = dy / length
  return { x: end.x + ux * along + uy * aside, y: end.y + uy * along - ux * aside }
}

/**
 * A straight arrow between the edges of two boxes, attached wherever the line between their middles leaves them (so
 * it never takes a detour when items move).
 */
export function straightArrow(from: Rect, to: Rect, size = ARROW_HEAD, ends: ArrowEnds = {}): ArrowPath {
  const start = borderPoint(from, center(to), ARROW_GAP, ends.fromOutline)
  const end = borderPoint(to, center(from), ARROW_GAP, ends.toOutline)
  const angle = Math.atan2(end.y - start.y, end.x - start.x)
  const head = marker(ends.head ?? 'arrow', end, angle, size)
  const tail = marker(ends.tail ?? 'none', start, angle + Math.PI, size)
  return {
    line: `M ${tail.base.x},${tail.base.y} L ${head.base.x},${head.base.y}`,
    head: head.marker?.d ?? '',
    headMarker: head.marker,
    tailMarker: tail.marker,
    start,
    end,
    label: { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 },
    startLabel: besideEnd(start, end),
    endLabel: besideEnd(end, start),
  }
}

/**
 * The bend of a curved arrow: a point beside the middle of the line between `a` and `b`, always to the same side
 * (left, going from a to b, so a reversed arrow bends the other way), further out the longer the line is.
 */
export function curveControl(a: Point, b: Point): Point {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const length = Math.hypot(dx, dy)
  if (!length) return a
  const offset = Math.min(120, Math.max(24, length * 0.2))
  return { x: (a.x + b.x) / 2 + (dy / length) * offset, y: (a.y + b.y) / 2 - (dx / length) * offset }
}

/** A point on the quadratic curve from `p0` over `c` to `p1` */
export const onCurve = (p0: Point, c: Point, p1: Point, t: number): Point => ({
  x: (1 - t) ** 2 * p0.x + 2 * (1 - t) * t * c.x + t ** 2 * p1.x,
  y: (1 - t) ** 2 * p0.y + 2 * (1 - t) * t * c.y + t ** 2 * p1.y,
})

/** A gently bent arrow between two boxes: it leaves and enters them toward the bend, and its head follows the curve */
export function curvedArrow(from: Rect, to: Rect, size = ARROW_HEAD, ends: ArrowEnds = {}): ArrowPath {
  const control = curveControl(center(from), center(to))
  const start = borderPoint(from, control, ARROW_GAP, ends.fromOutline)
  const end = borderPoint(to, control, ARROW_GAP, ends.toOutline)
  const head = marker(ends.head ?? 'arrow', end, Math.atan2(end.y - control.y, end.x - control.x), size)
  const tail = marker(ends.tail ?? 'none', start, Math.atan2(start.y - control.y, start.x - control.x), size)
  return {
    line: `M ${tail.base.x},${tail.base.y} Q ${control.x},${control.y} ${head.base.x},${head.base.y}`,
    head: head.marker?.d ?? '',
    headMarker: head.marker,
    tailMarker: tail.marker,
    start,
    end,
    label: onCurve(start, control, end, 0.5),
    startLabel: besideEnd(start, control),
    endLabel: besideEnd(end, control),
  }
}

/**
 * A slight tilt for a piece of paper on the board (a Polaroid, a sticky note in Friendly), always the same for the same
 * item: 0.6° to 2.1° either way
 */
export function tiltOf(id: string) {
  const t = (([...id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % 1000) / 1000) * 3 - 1.5
  return `${(t < 0 ? t - 0.6 : t + 0.6).toFixed(2)}deg`
}
