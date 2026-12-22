import { useState } from 'react'

/** A yes or no kept in this browser; only a yes is stored */
function useFlag(key: string) {
  const [on, setOn] = useState(() => {
    try {
      return localStorage.getItem(key) === '1'
    } catch {
      return false
    }
  })
  const change = (next: boolean) => {
    setOn(next)
    try {
      if (next) localStorage.setItem(key, '1')
      else localStorage.removeItem(key)
    } catch {
      // per-browser convenience only
    }
  }
  return [on, change] as const
}

/** Whether a card section (overview, folder, tag pages) is open; a closed one stays closed in this browser */
export function useSectionOpen(key: string) {
  const [closed, setClosed] = useFlag('localnotes:section-closed:' + key)
  return [!closed, (open: boolean) => setClosed(!open)] as const
}

/** Phones: whether a section of the overview shows all its cards (View all) instead of a row to swipe through */
export function useSectionAll(key: string) {
  return useFlag('localnotes:section-all:' + key)
}
