// Diagram shapes: what each one is called, how big it starts, and how its outline is drawn. Plain geometry (no React,
// no React Flow), so the canvas (nodes/ShapeNode), the menus' little pictures and the board's thumbnail draw the same.
import type { ArrowHead, LineStyle, ShapeKind } from '@/db/schema'
import type { Outline, Rect } from './geometry'

export interface ShapeInfo {
  label: string
  /** Size a new one starts at */
  size: { width: number; height: number }
  /** Text a new one starts with (empty: edited right away) */
  text?: string
  /** No text inside (the UML start and end dots) */
  noText?: boolean
}

export const SHAPES: Record<ShapeKind, ShapeInfo> = {
  rectangle: { label: 'Rectangle', size: { width: 160, height: 80 } },
  rounded: { label: 'Rounded box', size: { width: 160, height: 80 } },
  ellipse: { label: 'Ellipse', size: { width: 160, height: 90 } },
  diamond: { label: 'Decision', size: { width: 140, height: 100 } },
  parallelogram: { label: 'Input / output', size: { width: 170, height: 80 } },
  hexagon: { label: 'Preparation', size: { width: 170, height: 80 } },
  cylinder: { label: 'Database', size: { width: 120, height: 110 } },
  document: { label: 'Document', size: { width: 150, height: 90 } },
  actor: { label: 'Actor', size: { width: 80, height: 120 }, text: 'Actor' },
  package: { label: 'Package', size: { width: 220, height: 150 } },
  comment: { label: 'Comment', size: { width: 180, height: 90 } },
  lifeline: { label: 'Lifeline', size: { width: 140, height: 320 } },
  start: { label: 'Start', size: { width: 32, height: 32 }, noText: true },
  end: { label: 'End', size: { width: 36, height: 36 }, noText: true },
}

/** The shapes as the "Shapes" menus list them: flowchart first, then UML (the class box is its own item type) */
export const SHAPE_GROUPS: { label: string; kinds: (ShapeKind | 'class' | 'usecase')[] }[] = [
  { label: 'Flowchart', kinds: ['rectangle', 'rounded', 'ellipse', 'diamond', 'parallelogram', 'hexagon', 'cylinder', 'document'] },
  { label: 'UML', kinds: ['class', 'actor', 'usecase', 'package', 'comment', 'lifeline', 'start', 'end'] },
]

/** A use case is an ellipse, wider and with its own name in the menus */
export const USE_CASE = { label: 'Use case', size: { width: 190, height: 80 } }

/** The UML class box: its name in the menus and the size it starts at */
export const CLASS_INFO = { label: 'Class', size: { width: 220, height: 150 } }

/** What a diagram item is called in the Shapes menus */
export const diagramLabel = (kind: ShapeKind | 'class' | 'usecase') =>
  kind === 'class' ? CLASS_INFO.label : kind === 'usecase' ? USE_CASE.label : SHAPES[kind].label

/** What a shape is drawn with, in its own coordinates (0,0 to width,height) */
export interface ShapeDrawing {
  /** The outline, filled with the shape's colour */
  body: string
  /** Lines on top that are not filled (a cylinder's front rim, a comment's folded corner) */
  lines?: string
  /** Dashed lines (a lifeline's line) */
  dashed?: string
  /** Filled with the line colour (the UML start dot) */
  solid?: string
  /** Where the text goes */
  text: Rect
  /** The text sits under the drawing (an actor's name) rather than inside it */
  textBelow?: boolean
}

/** Height kept for an actor's name under the figure */
const ACTOR_LABEL = 22

export function drawShape(kind: ShapeKind, w: number, h: number): ShapeDrawing {
  const inset = (x: number, y: number) => ({ x, y, width: Math.max(0, w - 2 * x), height: Math.max(0, h - 2 * y) })
  switch (kind) {
    case 'rectangle':
      return { body: `M0,0 H${w} V${h} H0 Z`, text: inset(8, 6) }
    case 'rounded': {
      const r = Math.min(16, h / 3, w / 3)
      return { body: roundedRect(w, h, r), text: inset(10, 6) }
    }
    case 'ellipse':
      return { body: ellipse(w / 2, h / 2, w / 2, h / 2), text: inset(w * 0.15, h * 0.15) }
    case 'diamond':
      return { body: `M${w / 2},0 L${w},${h / 2} L${w / 2},${h} L0,${h / 2} Z`, text: inset(w * 0.22, h * 0.22) }
    case 'parallelogram': {
      const s = Math.min(w * 0.18, h * 0.6)
      return { body: `M${s},0 H${w} L${w - s},${h} H0 Z`, text: inset(s + 4, 6) }
    }
    case 'hexagon': {
      const s = Math.min(w * 0.2, h / 2)
      return { body: `M${s},0 H${w - s} L${w},${h / 2} L${w - s},${h} H${s} L0,${h / 2} Z`, text: inset(s, 6) }
    }
    case 'cylinder': {
      const ry = Math.min(h * 0.14, 16)
      return {
        body: `M0,${ry} A${w / 2},${ry} 0 0 1 ${w},${ry} V${h - ry} A${w / 2},${ry} 0 0 1 0,${h - ry} Z`,
        lines: `M0,${ry} A${w / 2},${ry} 0 0 0 ${w},${ry}`,
        text: { x: 8, y: ry * 2 + 2, width: Math.max(0, w - 16), height: Math.max(0, h - ry * 3 - 4) },
      }
    }
    case 'document': {
      const wave = Math.min(h * 0.14, 14)
      return {
        body: `M0,0 H${w} V${h - wave} C${w * 0.75},${h - wave * 2.6} ${w * 0.5},${h + wave * 0.6} ${w * 0.25},${h - wave * 0.4} S0,${h - wave} 0,${h - wave} Z`,
        text: { x: 8, y: 6, width: Math.max(0, w - 16), height: Math.max(0, h - wave * 2 - 6) },
      }
    }
    case 'actor': {
      const fh = Math.max(20, h - ACTOR_LABEL)
      const r = Math.min(fh * 0.13, w * 0.22)
      const cx = w / 2
      const neck = 1 + r * 2
      const hip = fh * 0.64
      const arms = fh * 0.36
      const reach = Math.min(w * 0.42, fh * 0.32)
      return {
        body: ellipse(cx, 1 + r, r, r),
        lines: `M${cx},${neck} V${hip} M${cx - reach},${arms} H${cx + reach} M${cx},${hip} L${cx - reach * 0.8},${fh} M${cx},${hip} L${cx + reach * 0.8},${fh}`,
        // The name may be wider than the figure: it is centred under it and may stick out on both sides
        text: { x: -60, y: fh + 2, width: w + 120, height: ACTOR_LABEL - 2 },
        textBelow: true,
      }
    }
    case 'package': {
      const tw = Math.min(w * 0.4, 110)
      const th = Math.min(22, h * 0.2)
      return {
        body: `M0,${th} V${h} H${w} V${th} Z M0,${th} V0 H${tw} V${th} Z`,
        text: { x: 8, y: th + 6, width: Math.max(0, w - 16), height: Math.max(0, h - th - 12) },
      }
    }
    case 'comment': {
      const f = Math.min(18, w / 4, h / 3)
      return {
        body: `M0,0 H${w - f} L${w},${f} V${h} H0 Z`,
        lines: `M${w - f},0 V${f} H${w}`,
        text: { x: 10, y: 8, width: Math.max(0, w - 10 - f), height: Math.max(0, h - 16) },
      }
    }
    case 'lifeline': {
      const hh = Math.min(44, h * 0.3)
      return {
        body: `M0,0 H${w} V${hh} H0 Z`,
        dashed: `M${w / 2},${hh} V${h}`,
        text: { x: 6, y: 2, width: Math.max(0, w - 12), height: Math.max(0, hh - 4) },
      }
    }
    case 'start': {
      const r = Math.min(w, h) / 2
      return { body: '', solid: ellipse(w / 2, h / 2, r, r), text: inset(0, 0) }
    }
    case 'end': {
      const r = Math.min(w, h) / 2
      return { body: ellipse(w / 2, h / 2, r - 1, r - 1), solid: ellipse(w / 2, h / 2, r * 0.58, r * 0.58), text: inset(0, 0) }
    }
  }
}

/** The outline arrows attach to (so they meet an ellipse or diamond where it is drawn, not at its box) */
export function shapeOutline(kind: ShapeKind): Outline {
  if (kind === 'ellipse' || kind === 'start' || kind === 'end') return 'ellipse'
  if (kind === 'diamond') return 'diamond'
  return 'rect'
}

/**
 * The box arrows attach to: a lifeline's messages meet its dashed line (below its head), not the edge of the box
 * around it; everything else uses its whole box
 */
export function attachBox(kind: ShapeKind, box: Rect): Rect {
  if (kind !== 'lifeline') return box
  const head = Math.min(44, box.height * 0.3)
  return { x: box.x + box.width / 2 - 1, y: box.y + head, width: 2, height: box.height - head }
}

function roundedRect(w: number, h: number, r: number) {
  return `M${r},0 H${w - r} A${r},${r} 0 0 1 ${w},${r} V${h - r} A${r},${r} 0 0 1 ${w - r},${h} H${r} A${r},${r} 0 0 1 0,${h - r} V${r} A${r},${r} 0 0 1 ${r},0 Z`
}

function ellipse(cx: number, cy: number, rx: number, ry: number) {
  return `M${cx - rx},${cy} A${rx},${ry} 0 1 0 ${cx + rx},${cy} A${rx},${ry} 0 1 0 ${cx - rx},${cy} Z`
}

// ---- arrows as UML relations ---------------------------------------------------------------

export interface ArrowStyle {
  head: ArrowHead
  tail: ArrowHead
  line: LineStyle
}

/**
 * The UML relations, each a combination of ends and line. The diamond of aggregation and composition sits at the
 * arrow's end, on the whole (draw from the part to the whole, or use Reverse).
 */
export const RELATIONS: { id: string; label: string; hint: string; style: ArrowStyle }[] = [
  { id: 'arrow', label: 'Arrow', hint: 'The usual arrow', style: { head: 'arrow', tail: 'none', line: 'solid' } },
  { id: 'association', label: 'Association', hint: 'A plain line', style: { head: 'none', tail: 'none', line: 'solid' } },
  { id: 'directed', label: 'Directed association', hint: 'Open arrowhead', style: { head: 'open', tail: 'none', line: 'solid' } },
  { id: 'inheritance', label: 'Inheritance', hint: 'Hollow triangle, toward the parent', style: { head: 'triangle', tail: 'none', line: 'solid' } },
  { id: 'realization', label: 'Realization', hint: 'Dashed, hollow triangle, toward the interface', style: { head: 'triangle', tail: 'none', line: 'dashed' } },
  { id: 'dependency', label: 'Dependency', hint: 'Dashed, open arrowhead', style: { head: 'open', tail: 'none', line: 'dashed' } },
  { id: 'aggregation', label: 'Aggregation', hint: 'Hollow diamond at the whole', style: { head: 'diamond', tail: 'none', line: 'solid' } },
  { id: 'composition', label: 'Composition', hint: 'Filled diamond at the whole', style: { head: 'diamond-filled', tail: 'none', line: 'solid' } },
  { id: 'both', label: 'Both ways', hint: 'Arrowheads at both ends', style: { head: 'arrow', tail: 'arrow', line: 'solid' } },
]

/** The relation an arrow's ends and line make, if they make one */
export function relationOf(style: ArrowStyle) {
  return RELATIONS.find((r) => r.style.head === style.head && r.style.tail === style.tail && r.style.line === style.line)
}

/** An arrow's ends and line, with the defaults filled in */
export const arrowStyle = (e: { head?: ArrowHead; tail?: ArrowHead; line?: LineStyle } | undefined): ArrowStyle => ({
  head: e?.head ?? 'arrow',
  tail: e?.tail ?? 'none',
  line: e?.line ?? 'solid',
})

export const ARROW_HEAD_NAMES: Record<ArrowHead, string> = {
  arrow: 'Arrow',
  open: 'Open arrow',
  triangle: 'Hollow triangle',
  diamond: 'Hollow diamond',
  'diamond-filled': 'Filled diamond',
  circle: 'Circle',
  none: 'None',
}

export const LINE_STYLE_NAMES: Record<LineStyle, string> = { solid: 'Solid', dashed: 'Dashed', dotted: 'Dotted' }

/** The stroke-dasharray of a line style */
export const dashOf = (line: LineStyle | undefined) => (line === 'dashed' ? '7 5' : line === 'dotted' ? '1.5 4' : undefined)

/** A class's name lines: «stereotype» (or <<stereotype>>) lines are shown small, above the name */
export function classNameLines(name: string): { text: string; stereotype: boolean }[] {
  return name
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .map((text) => {
      const m = /^(?:<<|«)\s*(.*?)\s*(?:>>|»)$/.exec(text)
      return m ? { text: `«${m[1]}»`, stereotype: true } : { text, stereotype: false }
    })
}
