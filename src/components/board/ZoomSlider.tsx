import { Panel, useReactFlow, useStore } from '@xyflow/react'
import { Map as MapIcon, Maximize, Minus, Plus } from 'lucide-react'
import { Tip } from '@/components/Tip'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { isTouchScreen } from '@/lib/keyboard'
import { motionMs } from '@/lib/joy'
import { FIT_PADDING } from './board-context'
import { useBarsFit } from './use-bars-fit'

const MIN_ZOOM = 0.1
const MAX_ZOOM = 2
// The slider works on a log scale, so every step feels like the same amount of zoom
const toSlider = (zoom: number) => Math.log(zoom)
const fromSlider = (value: number) => Math.exp(value)

/**
 * Zoom out / slider / zoom in, the zoom level (click for 100%), "fit all" and the minimap switch, in the bottom-left corner.
 * Touch screens zoom with two fingers, so there the slider makes room for buttons big enough to tap; elsewhere it gets shorter, then
 * goes, before the bar would reach the tools. On a narrow canvas the bar is just the zoom level, which opens the rest (the tools at the bottom need the room).
 */
export function ZoomSlider({ minimap, onMinimapChange }: { minimap: boolean; onMinimapChange: (on: boolean) => void }) {
  const zoom = useStore((s) => s.transform[2])
  const percent = Math.round(zoom * 100)
  const fits = useBarsFit()

  if (!fits) {
    return (
      // Above the tool bar, which takes the bottom edge of a narrow canvas (ToolDock)
      <Panel position="bottom-left" className="nodrag nopan !mb-[calc(15px+3.75rem)]">
        <Popover>
          <PopoverTrigger asChild>
            <Button variant="outline" size="sm" className="h-10 min-w-14 bg-background tabular-nums shadow-sm" aria-label={`Zoom ${percent}%`}>
              {percent}%
            </Button>
          </PopoverTrigger>
          <PopoverContent
            side="top"
            align="start"
            className="flex w-auto items-center gap-0.5 p-0.5"
            // A finger opened it: no focus on the first button, whose tooltip would show by itself (keys still move in)
            onOpenAutoFocus={(e) => isTouchScreen() && e.preventDefault()}
          >
            <ZoomControls percent={percent} zoom={zoom} minimap={minimap} onMinimapChange={onMinimapChange} />
          </PopoverContent>
        </Popover>
      </Panel>
    )
  }

  return (
    <Panel
      position="bottom-left"
      // Up to the tools: half their width, and a gap
      className="nodrag nopan flex max-w-[calc(50%-11.5rem)] items-center gap-0.5 rounded-lg border bg-background p-0.5 shadow-sm"
    >
      <ZoomControls percent={percent} zoom={zoom} minimap={minimap} onMinimapChange={onMinimapChange} />
    </Panel>
  )
}

function ZoomControls({
  percent,
  zoom,
  minimap,
  onMinimapChange,
}: {
  percent: number
  zoom: number
  minimap: boolean
  onMinimapChange: (on: boolean) => void
}) {
  const { zoomTo, zoomIn, zoomOut, fitView } = useReactFlow()
  return (
    <>
      <Tip label="Zoom out">
        <Button variant="ghost" size="icon-xs" className="size-8 pointer-coarse:size-10" aria-label="Zoom out" onClick={() => void zoomOut({ duration: motionMs(150) })}>
          <Minus />
        </Button>
      </Tip>
      <span className="@container flex w-28 min-w-0 shrink pointer-coarse:hidden">
        <input
          type="range"
          aria-label="Zoom"
          aria-valuetext={`${percent}%`}
          min={toSlider(MIN_ZOOM)}
          max={toSlider(MAX_ZOOM)}
          step={0.01}
          value={toSlider(zoom)}
          onChange={(e) => void zoomTo(fromSlider(Number(e.target.value)))}
          className="h-8 w-full min-w-0 cursor-pointer accent-primary @max-[3rem]:hidden"
        />
      </span>
      <Tip label="Zoom in">
        <Button variant="ghost" size="icon-xs" className="size-8 pointer-coarse:size-10" aria-label="Zoom in" onClick={() => void zoomIn({ duration: motionMs(150) })}>
          <Plus />
        </Button>
      </Tip>
      <Tip label="Reset to 100%">
        <Button
          variant="ghost"
          size="xs"
          className="h-8 w-12 justify-center tabular-nums pointer-coarse:h-10"
          aria-label={`Zoom ${percent}%, reset to 100%`}
          onClick={() => void zoomTo(1, { duration: motionMs(150) })}
        >
          {percent}%
        </Button>
      </Tip>
      <Tip label="Fit everything in view">
        <Button
          variant="ghost"
          size="icon-xs"
          className="size-8 pointer-coarse:size-10"
          aria-label="Fit everything in view"
          onClick={() => void fitView({ duration: motionMs(250), padding: FIT_PADDING, maxZoom: 1 })}
        >
          <Maximize />
        </Button>
      </Tip>
      <Tip label={minimap ? 'Hide minimap' : 'Show minimap'}>
        <Button
          variant={minimap ? 'secondary' : 'ghost'}
          size="icon-xs"
          className="size-8 pointer-coarse:size-10"
          aria-label="Minimap"
          aria-pressed={minimap}
          onClick={() => onMinimapChange(!minimap)}
        >
          <MapIcon />
        </Button>
      </Tip>
    </>
  )
}
