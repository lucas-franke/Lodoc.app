import { useSyncExternalStore } from 'react'
import {
  applyAppearance,
  changeLook,
  readAppearance,
  resetAll,
  resetSection,
  saveAppearance,
  withTheme,
  type Appearance,
  type AppearanceSection,
} from '@/lib/appearance'
import { pickForNewLodoc } from '@/lib/site-pick'

// A tiny shared store: the panel, the sidebar button and anything else read the same settings.
let current: Appearance = readAppearance()
const listeners = new Set<() => void>()

function set(next: Appearance) {
  current = next
  applyAppearance(next)
  saveAppearance(next)
  listeners.forEach((l) => l())
}

export const updateAppearance = (patch: Partial<Appearance>) => set(changeLook(current, patch))
/** Another theme, with all that comes with it (withTheme) */
export const chooseTheme = (theme: string) => set(withTheme(current, theme))
/** Back to the default look; contrast and motion (the Accessibility menu) and the own themes stay as they are */
export const resetAppearance = () => set(resetAll(current))
/** All settings at once, e.g. from a backup, or after a change to the own themes (addTheme and the like) */
export const replaceAppearance = (next: Appearance) => set(next)
/** One panel of Settings › Appearance back to its defaults */
export const resetAppearanceSection = (section: AppearanceSection) => set(resetSection(current, section))
export const getAppearance = () => current
export function onAppearanceChange(listener: () => void) {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}
/**
 * A change that came from another device (sync/themes.ts). Every open tab hears of it, and each has its own theme in
 * use: what is saved is the saved look with the change, not this tab's whole look over that of another.
 */
export function updateFromSync(update: (a: Appearance) => Appearance) {
  const saved = update(readAppearance())
  current = update(current)
  applyAppearance(current)
  saveAppearance(saved)
  listeners.forEach((l) => l())
}

/** A new Lodoc starts in the theme picked on the website's About page, if one was; one that has been used stays as it is */
export function startWithSiteLook() {
  try {
    const pick = pickForNewLodoc(localStorage)
    if (pick) set({ ...withTheme(current, pick.style), tint: pick.tint })
  } catch {
    // no storage, no pick
  }
}

/** Applies the saved settings to <html>; called before the first render so nothing jumps. */
export const applySavedAppearance = () => applyAppearance(current)

export function useAppearance(): Appearance {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => current,
  )
}
