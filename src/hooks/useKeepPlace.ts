import { useLayoutEffect, type RefObject } from 'react'

/**
 * Keeps what you see in place when the content gets shorter near its end. A row that closes there leaves the page
 * shorter than it is scrolled, and the browser would pull everything down, away from the pointer. Instead the missing
 * room is kept in `spacer` (an empty element right after the content) until you scroll away from it or the content
 * grows again. `page`: another page starts afresh.
 */
export function useKeepPlace(content: RefObject<HTMLElement | null>, spacer: RefObject<HTMLElement | null>, page: string) {
  useLayoutEffect(() => {
    const el = content.current
    const room = spacer.current
    const scroller = scrollerOf(el)
    if (!el || !room || !scroller) return
    room.style.setProperty('height', '0px')
    let height = el.offsetHeight
    let top = scroller.scrollTop
    const check = () => {
      const shorter = el.offsetHeight < height
      height = el.offsetHeight
      // Shorter: hold on to where it was scrolled to, as the browser may have moved it already
      if (!shorter) top = scroller.scrollTop
      const had = room.offsetHeight
      const need = Math.max(0, Math.ceil(top + scroller.clientHeight - (scroller.scrollHeight - had)))
      // Room is only added when something closed; otherwise it can only go
      if (shorter ? need !== had : need < had) room.style.setProperty('height', `${need}px`)
      if (shorter && scroller.scrollTop !== top) scroller.scrollTop = top
    }
    // After layout and before the page is painted, so nothing is seen to move
    const observer = new ResizeObserver(check)
    observer.observe(el)
    scroller.addEventListener('scroll', check, { passive: true })
    return () => {
      observer.disconnect()
      scroller.removeEventListener('scroll', check)
    }
  }, [content, spacer, page])
}

function scrollerOf(el: HTMLElement | null) {
  for (let p = el?.parentElement; p; p = p.parentElement) if (/auto|scroll/.test(getComputedStyle(p).overflowY)) return p
  return null
}
