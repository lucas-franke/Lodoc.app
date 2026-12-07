import { Panel, useStore } from '@xyflow/react'
import { FileText, ImagePlus, MoveUpRight, Redo2, Shapes, SquareDashed, StickyNote, Type, Undo2, type LucideIcon } from 'lucide-react'
import { Tip } from '@/components/Tip'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import type { ShapeKind } from '@/db/schema'
import { cn } from '@/lib/utils'
import { ShapeGlyph } from './ShapeGlyph'
import { SHAPE_GROUPS, diagramLabel } from './shapes'
import { TOOL_KEYS, type Tool } from './use-board-shortcuts'

/**
 * The bar at the bottom of a board that adds things to it: a note, text, a sticky note, an image, a frame, an arrow
 * (each with its key, shown in its tooltip), and undo and redo, which touch screens have no keys for. In the middle of
 * the bottom edge; on a narrow screen the zoom button sits above it (ZoomSlider), as both don't fit side by side.
 */
export function ToolDock({
  arrowMode,
  canUndo,
  canRedo,
  onTool,
  onUndo,
  onRedo,
  shapeMenuOpen,
  onShapeMenuOpenChange,
  onShape,
}: {
  /** The arrow tool is on (waiting for its first or second item) */
  arrowMode: boolean
  canUndo: boolean
  canRedo: boolean
  onTool: (tool: Tool) => void
  onUndo: () => void
  onRedo: () => void
  /** The Shapes menu (opened from its button, or with its key through onTool) */
  shapeMenuOpen: boolean
  onShapeMenuOpenChange: (open: boolean) => void
  onShape: (kind: ShapeKind | 'class' | 'usecase') => void
}) {
  const hasSelection = useStore((s) => s.nodes.some((n) => n.selected))

  const tool = (t: Tool, label: string, Icon: LucideIcon, extra?: { pressed?: boolean; className?: string }) => (
    <Tip key={t} label={label} shortcut={TOOL_KEYS[t]}>
      <Button
        variant={extra?.pressed ? 'secondary' : 'ghost'}
        size="icon-sm"
        className={cn('pointer-coarse:size-10', extra?.className)}
        aria-label={label}
        aria-keyshortcuts={TOOL_KEYS[t]}
        aria-pressed={extra?.pressed}
        data-testid={`board-tool-${t}`}
        onClick={() => onTool(t)}
      >
        <Icon />
      </Button>
    </Tip>
  )

  return (
    <Panel position="bottom-center" className="nodrag nopan">
      <div role="toolbar" aria-label="Add to board" data-testid="board-dock" className="board-dock flex items-center gap-0.5 rounded-xl border bg-background p-1 shadow-md">
        {tool('note', 'Note…', FileText)}
        {tool('text', 'Text', Type)}
        {tool('sticky', 'Sticky note', StickyNote)}
        {tool('image', 'Image…', ImagePlus)}
        {tool('frame', hasSelection ? 'Frame around selection' : 'Frame', SquareDashed)}
        <DropdownMenu open={shapeMenuOpen} onOpenChange={onShapeMenuOpenChange}>
          <Tip label="Shapes and UML" shortcut={TOOL_KEYS.shape}>
            <DropdownMenuTrigger asChild>
              <Button
                variant={shapeMenuOpen ? 'secondary' : 'ghost'}
                size="icon-sm"
                className="pointer-coarse:size-10"
                aria-label="Shapes and UML"
                aria-keyshortcuts={TOOL_KEYS.shape}
                data-testid="board-tool-shape"
              >
                <Shapes />
              </Button>
            </DropdownMenuTrigger>
          </Tip>
          <ShapeMenuContent onShape={onShape} />
        </DropdownMenu>
        {/* Touch screens draw arrows from the dots on an item, or with "Connect to…" in its menu */}
        {tool('arrow', 'Arrow', MoveUpRight, { pressed: arrowMode, className: 'pointer-coarse:hidden' })}
        <div aria-hidden className="mx-0.5 h-5 w-px bg-border" />
        <Tip label="Undo" shortcut="Ctrl Z">
          <Button variant="ghost" size="icon-sm" className="pointer-coarse:size-10" aria-label="Undo" aria-keyshortcuts="Control+Z" disabled={!canUndo} onClick={onUndo}>
            <Undo2 />
          </Button>
        </Tip>
        <Tip label="Redo" shortcut="Ctrl Shift Z">
          <Button variant="ghost" size="icon-sm" className="pointer-coarse:size-10" aria-label="Redo" aria-keyshortcuts="Control+Shift+Z" disabled={!canRedo} onClick={onRedo}>
            <Redo2 />
          </Button>
        </Tip>
      </div>
    </Panel>
  )
}

/** The Shapes menu: the flowchart shapes and the UML ones as little pictures, four to a row */
function ShapeMenuContent({ onShape }: { onShape: (kind: ShapeKind | 'class' | 'usecase') => void }) {
  return (
    // Focus goes to the new item's text field, not back to the Shapes button (that would take it from the field, and
    // what is typed next would land on the board's shortcut keys)
    <DropdownMenuContent side="top" align="center" sideOffset={8} className="w-80" data-testid="board-shape-menu" onCloseAutoFocus={(e) => e.preventDefault()}>
      {SHAPE_GROUPS.map((group) => (
        <div key={group.label} role="group" aria-label={group.label}>
          <DropdownMenuLabel className="text-xs text-muted-foreground">{group.label}</DropdownMenuLabel>
          <div className="grid grid-cols-4 gap-0.5">
            {group.kinds.map((kind) => (
              <DropdownMenuItem
                key={kind}
                data-testid={`board-shape-${kind}`}
                className="flex-col gap-1 px-1 py-2 text-center text-[11px] leading-tight"
                onSelect={() => onShape(kind)}
              >
                <ShapeGlyph kind={kind} />
                {diagramLabel(kind)}
              </DropdownMenuItem>
            ))}
          </div>
        </div>
      ))}
    </DropdownMenuContent>
  )
}
