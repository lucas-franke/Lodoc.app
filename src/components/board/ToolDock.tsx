import { Panel, useStore } from '@xyflow/react'
import { FileText, ImagePlus, MoveUpRight, Redo2, SquareDashed, StickyNote, Type, Undo2, type LucideIcon } from 'lucide-react'
import { Tip } from '@/components/Tip'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { TOOL_KEYS, type Tool } from './use-board-shortcuts'

/**
 * The bar at the bottom of a board that adds things to it: a note, text, a sticky note, an image, a frame, an arrow
 * (each with its key, shown in its tooltip), and undo and redo, which touch screens have no keys for. In the middle of
 * the bottom edge; on a narrow canvas the zoom button sits above it (ZoomSlider), as both don't fit side by side.
 */
export function ToolDock({
  arrowMode,
  canUndo,
  canRedo,
  onTool,
  onUndo,
  onRedo,
}: {
  /** The arrow tool is on (waiting for its first or second item) */
  arrowMode: boolean
  canUndo: boolean
  canRedo: boolean
  onTool: (tool: Tool) => void
  onUndo: () => void
  onRedo: () => void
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
