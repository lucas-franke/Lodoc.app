import type { ShapeKind } from '@/db/schema'
import { cn } from '@/lib/utils'
import { CLASS_INFO, SHAPES, USE_CASE, drawShape } from './shapes'

/** A shape's outline as SVG, filling `w` by `h` (the shape on the canvas, and the little pictures in the menus) */
export function ShapeSvg({ kind, w, h, className }: { kind: ShapeKind; w: number; h: number; className?: string }) {
  const d = drawShape(kind, w, h)
  return (
    <svg aria-hidden width={w} height={h} viewBox={`0 0 ${w} ${h}`} className={cn('board-shape-svg size-auto overflow-visible', className)}>
      {d.body && <path d={d.body} className="board-shape-body" />}
      {d.lines && <path d={d.lines} className="board-shape-line" />}
      {d.dashed && <path d={d.dashed} className="board-shape-line" strokeDasharray="6 5" />}
      {d.solid && <path d={d.solid} className="board-shape-solid" />}
    </svg>
  )
}

const GLYPH = { width: 36, height: 24 }

/** A diagram item as a small picture in its own proportions, for the Shapes menus */
export function ShapeGlyph({ kind }: { kind: ShapeKind | 'class' | 'usecase' }) {
  if (kind === 'class') {
    const { width: w, height: h } = fit(CLASS_INFO.size)
    return (
      <span className="board-glyph grid place-items-center" style={GLYPH}>
        <svg aria-hidden width={w} height={h} viewBox={`0 0 ${w} ${h}`} className="board-shape-svg size-auto overflow-visible">
          <rect x={0} y={0} width={w} height={h} className="board-shape-body" />
          <path d={`M0,${h * 0.32} H${w} M0,${h * 0.66} H${w}`} className="board-shape-line" />
        </svg>
      </span>
    )
  }
  const shape: ShapeKind = kind === 'usecase' ? 'ellipse' : kind
  const { width, height } = fit(kind === 'usecase' ? USE_CASE.size : SHAPES[shape].size)
  return (
    <span className="board-glyph grid place-items-center" style={GLYPH}>
      <ShapeSvg kind={shape} w={width} h={height} />
    </span>
  )
}

/** Scaled to fit the glyph's box, keeping proportions (small shapes, like the start dot, stay small) */
function fit(size: { width: number; height: number }) {
  const scale = Math.min(GLYPH.width / size.width, GLYPH.height / size.height, size.width < 60 ? 0.45 : 1)
  return { width: Math.max(4, Math.round(size.width * scale)), height: Math.max(4, Math.round(size.height * scale)) }
}
