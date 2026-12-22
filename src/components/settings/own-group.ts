import { useSyncExternalStore } from 'react'
import type { OwnGroup } from '@/lib/settings-index'

// The group of settings open in an own theme's panel. Outside the panel, so search can open the right one before it
// looks for its row, and it stays while you go from one theme or section to another.
let group: OwnGroup = 'colour'
const listeners = new Set<() => void>()

export function showOwnGroup(next: OwnGroup) {
  group = next
  listeners.forEach((l) => l())
}

export const useOwnGroup = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => group,
  )
