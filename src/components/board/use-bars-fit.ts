import { useStore } from '@xyflow/react'

/** Where the tools in the middle of the bottom edge and the zoom bar in its corner fit side by side, the slider hidden */
const BARS_WIDTH_REM = 49

/**
 * Whether the canvas has room for the zoom bar beside the tool bar (ToolDock). Measured on the canvas and in rem, as the
 * sidebar and a larger text size take room too. Without it the zoom bar is one button above the tools (ZoomSlider).
 */
export function useBarsFit() {
  return useStore((s) => !s.width || s.width >= BARS_WIDTH_REM * parseFloat(getComputedStyle(document.documentElement).fontSize))
}
