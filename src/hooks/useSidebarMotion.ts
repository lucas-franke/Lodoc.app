import { useLayoutEffect, useRef, useState } from 'react'
import { WIDE_SCREEN } from '@/lib/appearance'
import { reducedMotion } from '@/lib/joy'

const TIMING: KeyframeAnimationOptions = { duration: 220, easing: 'cubic-bezier(0.4, 0, 0.2, 1)' }

/**
 * Slides the sidebar in and out: beside the page (wide screens) the page moves along with it; over the page (phones) the
 * dimming fades with it. `shown` stays true until it is out, so it is still there to be seen leaving. Nothing moves on
 * loading the app or with reduced motion. Toggled again halfway, it turns around where it is.
 */
export function useSidebarMotion(open: boolean) {
  const panel = useRef<HTMLDivElement>(null)
  const backdrop = useRef<HTMLDivElement>(null)
  const running = useRef<Animation[]>([])
  const [last, setLast] = useState(open)
  const [closing, setClosing] = useState(false)
  if (open !== last) {
    setLast(open)
    setClosing(!open && !reducedMotion())
  }

  const was = useRef(open)
  useLayoutEffect(() => {
    if (was.current === open) return
    was.current = open
    const el = panel.current
    const dim = backdrop.current
    if (!el || !dim || reducedMotion()) return
    const wide = window.matchMedia(WIDE_SCREEN).matches
    const away: Keyframe = wide ? { marginLeft: `${-el.offsetWidth}px` } : { transform: 'translateX(-100%)' }
    const there: Keyframe = wide ? { marginLeft: '0px' } : { transform: 'translateX(0)' }
    // Where they are now, if they are still on their way
    const halfway = running.current.some((a) => a.playState === 'running')
    const { marginLeft, transform } = getComputedStyle(el)
    const { opacity } = getComputedStyle(dim)
    const now: Keyframe = wide ? { marginLeft } : { transform }
    for (const a of running.current) a.cancel()
    // Forwards: closed, it stays out of sight until React has removed it
    const timing: KeyframeAnimationOptions = { ...TIMING, fill: open ? 'none' : 'forwards' }
    const slide = el.animate([halfway ? now : open ? away : there, open ? there : away], timing)
    const fade = dim.animate([{ opacity: halfway ? opacity : open ? 0 : 1 }, { opacity: open ? 1 : 0 }], timing)
    running.current = [slide, fade]
    if (!open) slide.onfinish = () => setClosing(false)
  }, [open])

  return { shown: open || closing, panelRef: panel, backdropRef: backdrop }
}
