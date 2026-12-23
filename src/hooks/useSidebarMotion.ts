import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { WIDE_SCREEN } from '@/lib/appearance'
import { reducedMotion } from '@/lib/joy'

const TIMING: KeyframeAnimationOptions = { duration: 220, easing: 'cubic-bezier(0.4, 0, 0.2, 1)' }

/** Fixed to the screen from within a page: they don't move along, and a transform around them would take them off their place */
const FIXED = '[data-outline], .note-format-bar'

/** The largest parts of a page that can be moved without moving what is fixed to the screen */
const movable = (el: Element): Element[] =>
  el.matches(FIXED) ? [] : el.querySelector(FIXED) ? [...el.children].flatMap(movable) : [el]

/** A board's own bars, and what is centered on it: they keep to the edges of the canvas instead of moving along with it */
const ANCHORED = '.react-flow__panel, [data-canvas-anchored]'

const leftOf = (el: Element) => el.getBoundingClientRect().left

/** Where things were just before the sidebar was opened or closed */
type Before = { panel: number | null; dim: string | null; parts: Map<Element, number>; anchored: Map<Element, number> }

/**
 * Whether the sidebar is open, and its sliding in and out: beside the page (wide screens) the page moves along with it;
 * over the page (phones) the dimming fades with it. The layout changes once, at the start; from there on everything
 * moves from where it was to where it belongs with transforms alone, so the page isn't laid out and painted again for
 * each frame. Nothing moves on loading the app or with reduced motion. Toggled again halfway, it turns around where it is.
 *
 * The sidebar stays mounted while it is closed (`hidden`: out of sight), so it is complete when it comes back. Where it
 * starts closed (phones) it is first `mounted` once the browser is idle, or when it is opened before that.
 */
export function useSidebarMotion(initiallyOpen: () => boolean) {
  const panelRef = useRef<HTMLDivElement>(null)
  const backdropRef = useRef<HTMLDivElement>(null)
  /** The path in the page's header, and the page's scroller: what moves along */
  const trailRef = useRef<HTMLDivElement>(null)
  const pageRef = useRef<HTMLDivElement>(null)
  const running = useRef<Animation[]>([])
  const before = useRef<Before | null>(null)
  /** Takes back what is only there while things slide */
  const settle = useRef<() => void>(undefined)

  const [open, setOpenState] = useState(initiallyOpen)
  const [mounted, setMounted] = useState(open)
  const [last, setLast] = useState(open)
  const [closing, setClosing] = useState(false)
  if (open !== last) {
    setLast(open)
    setClosing(!open && !reducedMotion())
    setMounted(true)
  }

  useEffect(() => {
    const idle = window.requestIdleCallback ?? ((fn: () => void) => window.setTimeout(fn, 1500))
    idle(() => setMounted(true))
  }, [])

  const setOpen = useCallback((next: boolean | ((open: boolean) => boolean)) => {
    const panel = panelRef.current
    const page = pageRef.current?.firstElementChild
    const anchored = [...(page?.querySelectorAll(ANCHORED) ?? [])]
    const parts = [trailRef.current, ...(page ? movable(page) : [])].filter((el) => el !== null)
    before.current = {
      panel: panel && !panel.hasAttribute('data-hidden') ? leftOf(panel) : null,
      dim: backdropRef.current && getComputedStyle(backdropRef.current).opacity,
      parts: new Map(parts.map((el) => [el, leftOf(el)])),
      anchored: new Map(anchored.map((el) => [el, leftOf(el)])),
    }
    setOpenState(next)
  }, [])

  useLayoutEffect(() => {
    const was = before.current
    before.current = null
    const panel = panelRef.current
    const dim = backdropRef.current
    for (const a of running.current) a.cancel()
    running.current = []
    settle.current?.()
    settle.current = undefined
    if (!was || !panel || !dim || reducedMotion()) return
    const wide = window.matchMedia(WIDE_SCREEN).matches
    // Forwards: closed, it stays out of sight until React has hidden it
    const timing: KeyframeAnimationOptions = { ...TIMING, fill: open ? 'none' : 'forwards' }
    const slide = (el: Element, from: number, to: number, options: KeyframeAnimationOptions = TIMING) =>
      el.animate([{ transform: `translateX(${from}px)` }, { transform: `translateX(${to}px)` }], options)

    // All is measured before anything starts to move, so the browser lays the page out once
    const width = panel.offsetWidth
    const place = leftOf(panel)
    const moves = wide ? [...was.parts].filter(([el]) => el.isConnected).map(([el, left]) => [el, left - leftOf(el)] as const) : []
    const anchored = wide ? [...was.anchored].filter(([el]) => el.isConnected).map(([el, left]) => ({ el, left, now: leftOf(el), placed: leftOf(el) })) : []

    const page = pageRef.current
    if (wide && page) {
      // Closing, the page sticks out to the right at first: no scroll bar for that
      page.style.overflowX = 'hidden'
      settle.current = () => {
        panel.style.zIndex = page.style.overflowX = page.style.marginLeft = page.style.paddingLeft = page.style.marginRight = ''
      }
    }
    // Opening, the page starts out under the sidebar's place, where its scroller would cut it off: until all is in
    // place the scroller reaches under the sidebar (which stays on top). A canvas also keeps the width it had, so it
    // doesn't end short of the window's edge.
    if (open && wide && page) {
      panel.style.zIndex = '1'
      page.style.marginLeft = `${-width}px`
      page.style.paddingLeft = `${width}px`
      if (anchored.length) {
        page.style.marginRight = `${-width}px`
        for (const a of anchored) a.placed = leftOf(a.el)
      }
    }
    // How far the canvas itself moves: its bars make up for it
    const canvas = page?.firstElementChild
    const canvasBy = moves.find(([el]) => el === canvas)?.[1] ?? 0

    const panelSlide = slide(panel, was.panel === null ? -width : was.panel - place, open ? 0 : -width, timing)
    const from = was.panel === null ? 0 : (was.dim ?? 1)
    running.current = [
      panelSlide,
      dim.animate([{ opacity: from }, { opacity: open ? 1 : 0 }], timing),
      ...moves.filter(([, by]) => Math.abs(by) >= 1).map(([el, by]) => slide(el, by, 0)),
      // Added to the transform some of them are centered with
      ...anchored
        .map(({ el, left, now, placed }) => [el, left - placed - canvasBy, now - placed] as const)
        .filter(([, from, to]) => Math.abs(from) >= 1 || Math.abs(to) >= 1)
        .map(([el, from, to]) => slide(el, from, to, { ...TIMING, composite: 'add' })),
    ]
    panelSlide.onfinish = () => {
      settle.current?.()
      settle.current = undefined
      if (!open) setClosing(false)
    }
  }, [open])

  return { open, setOpen, mounted, hidden: !open && !closing, panelRef, backdropRef, trailRef, pageRef }
}
