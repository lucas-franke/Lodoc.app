import { Dices, RotateCcw } from 'lucide-react'
import { useTheme } from 'next-themes'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  chooseTheme,
  getAppearance,
  replaceAppearance,
  resetAppearance,
  resetAppearanceSection,
  updateAppearance,
  useAppearance,
} from '@/hooks/useAppearance'
import { crossfade, playOnce } from '@/lib/joy'
import { notify } from '@/lib/notify'
import { themeLink } from '@/lib/theme-link'
import { addTheme, deleteTheme, ownThemeOf, randomAppearance, renameTheme, resetSection, restoreTheme, sameLook, themeValues, type Appearance, type AppearanceSection } from '@/lib/appearance'

/** Phones and tablets have a share sheet people know; on a computer the link is simply copied */
export const canShare = () => 'share' in navigator && window.matchMedia('(pointer: coarse)').matches

/**
 * Editing the look in Settings › Appearance: choosing a theme, changing a setting, resetting a panel, the own themes
 * (new, rename, duplicate, share, delete), and Randomize (for an own theme) and Reset all with an Undo beside them until the next change. Light or dark is next-themes'
 * own, so it is kept beside the rest.
 */
export function useLookEditing() {
  const a = useAppearance()
  const { theme: mode, setTheme } = useTheme()
  // After "Reset all" or "Randomize": what to bring back with Undo
  const [undo, setUndo] = useState<{ appearance: Appearance; mode: string | undefined; status: string } | null>(null)

  const change = (patch: Partial<Appearance>) => {
    updateAppearance(patch)
    setUndo(null)
  }
  const choose =
    <K extends keyof Appearance>(key: K) =>
    (value: Appearance[K]) =>
      change({ [key]: value } as Partial<Appearance>)
  const pickTheme = (theme: string) => {
    chooseTheme(theme)
    setUndo(null)
  }
  const setMode = (next: string) => {
    setTheme(next)
    setUndo(null)
  }

  /** A new own theme from the look in use; nothing changes but that it can be changed now */
  const newTheme = () => {
    replaceAppearance(addTheme(getAppearance()))
    setUndo(null)
  }
  const rename = (name: string) => {
    const now = getAppearance()
    if (now.own) replaceAppearance(renameTheme(now, now.own, name))
    setUndo(null)
  }
  const duplicate = () => {
    const now = getAppearance()
    const theme = ownThemeOf(now)
    if (theme) replaceAppearance(addTheme(now, themeValues(theme), theme.name))
    setUndo(null)
  }
  /** The theme's link: to the system's share sheet on a phone, else copied */
  const share = async () => {
    const theme = ownThemeOf(getAppearance())
    if (!theme) return
    const url = themeLink({ name: theme.name, values: themeValues(theme) })
    try {
      if (canShare()) await navigator.share({ title: theme.name, url })
      else {
        await navigator.clipboard.writeText(url)
        notify(`Link to "${theme.name}" copied`, { level: 'success' })
      }
    } catch (e) {
      // Closing the share sheet is no failure
      if ((e as Error).name !== 'AbortError') notify("The link couldn't be copied: the browser didn't allow it", { level: 'error' })
    }
  }
  const remove = () => {
    const before = getAppearance()
    const theme = ownThemeOf(before)
    if (!theme) return
    const index = before.ownThemes.indexOf(theme)
    replaceAppearance(deleteTheme(before, theme.id))
    setUndo(null)
    notify(`Deleted the theme "${theme.name}"`, { action: { label: 'Undo', onClick: () => replaceAppearance(restoreTheme(getAppearance(), theme, index)) } })
  }

  /** A panel's Reset, only while its settings differ from the defaults (resetSection). Theme includes light or dark. */
  const resetFor = (section: AppearanceSection) => {
    const withMode = section === 'theme'
    if (sameLook(a, resetSection(a, section)) && (!withMode || mode === 'system')) return undefined
    return () => {
      resetAppearanceSection(section)
      if (withMode) setTheme('system')
      setUndo(null)
    }
  }

  const resetAll = () => {
    const before = getAppearance()
    resetAppearance()
    setTheme('system')
    setUndo({ appearance: before, mode, status: 'Back to defaults' })
  }
  const randomize = (e: React.MouseEvent<HTMLButtonElement>) => {
    const before = getAppearance()
    // The dice roll, and the new look fades in
    const dice = e.currentTarget.querySelector('svg')
    if (dice) playOnce(dice, 'joy-roll')
    crossfade(() => updateAppearance(randomAppearance(before)))
    // Undo keeps the look from before the first of several rolls in a row
    setUndo((u) => (u?.status === 'Randomized' ? u : { appearance: before, mode, status: 'Randomized' }))
  }
  const undoReset = () => {
    if (!undo) return
    replaceAppearance(undo.appearance)
    if (undo.mode) setTheme(undo.mode)
    setUndo(null)
  }

  // Undo, beside the action it takes back; `quiet` where there is only room for the button
  const undoFor = (status: string, quiet = false) =>
    undo?.status === status && (
      <span className="flex items-center gap-1 text-xs text-muted-foreground" role="status">
        <span className={quiet ? 'sr-only' : undefined}>{status}</span>
        <Button variant="outline" size="xs" onClick={undoReset}>
          Undo
        </Button>
      </span>
    )

  /** Randomize, for the own theme's panel; on a phone the dice alone, so the theme's name has room */
  const randomizeAction = (
    <>
      {undoFor('Randomized', true)}
      <Button variant="ghost" size="xs" onClick={randomize}>
        <Dices /> <span className="max-sm:sr-only">Randomize</span>
      </Button>
    </>
  )
  /** Reset all, for the end of the section */
  const resetAllAction = (
    <>
      <Button variant="ghost" size="sm" className="-ml-2.5" onClick={resetAll}>
        <RotateCcw /> Reset all
      </Button>
      {undoFor('Back to defaults')}
    </>
  )

  return { a, mode, setMode, change, choose, pickTheme, newTheme, rename, duplicate, share, remove, resetFor, randomizeAction, resetAllAction }
}
