import { useSyncExternalStore } from 'react'
import { WIDE_SCREEN } from '@/lib/appearance'

// One for all: every row and card asks
let query: MediaQueryList | undefined
const wide = () => (query ??= window.matchMedia(WIDE_SCREEN))
const subscribe = (onChange: () => void) => {
  wide().addEventListener('change', onChange)
  return () => wide().removeEventListener('change', onChange)
}
const matches = () => wide().matches

/** True on screens where the floating sidebar applies (see WIDE_SCREEN) */
export const useWideScreen = () => useSyncExternalStore(subscribe, matches)
