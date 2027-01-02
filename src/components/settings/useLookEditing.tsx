import { Copy, Dices, Link, Pencil, RotateCcw, Share, Trash2 } from 'lucide-react'
import { useTheme } from 'next-themes'
import { useState } from 'react'
import type { MenuEntry } from '@/components/ItemMenu'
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
import { holdKeyboard } from '@/lib/keyboard'
import { notify } from '@/lib/notify'
import { themeLink } from '@/lib/theme-link'
import { addTheme, deleteTheme, randomAppearance, renameTheme, resetSection, restoreLook, restoreTheme, sameLook, themeValues, type Appearance, type AppearanceSection } from '@/lib/appearance'

/** Phones and tablets have a share sheet people know; on a computer the link is simply copied */
const canShare = () => 'share' in navigator && window.matchMedia('(pointer: coarse)').matches

/**
 * Editing the look in Settings › Appearance: choosing a theme, changing a setting, resetting a panel, the own themes
 * (new, rename, and a menu for each with duplicate, share and delete), and Randomize (for an own theme) and Reset all with an Undo beside them until the next change. Light or dark is next-themes'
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
  // The rest of what can be done with an own theme takes its id, as it needn't be the one in use
  const themeById = (id: string) => getAppearance().ownThemes.find((t) => t.id === id)
  const rename = (id: string, name: string) => {
    replaceAppearance(renameTheme(getAppearance(), id, name))
    setUndo(null)
  }
  /** The copy of the theme in use takes its place, to go on with; the copy of another is only added */
  const duplicate = (id: string) => {
    const now = getAppearance()
    const theme = themeById(id)
    if (!theme) return
    const added = addTheme(now, themeValues(theme), theme.name)
    replaceAppearance(now.own === id ? added : { ...now, ownThemes: added.ownThemes })
    setUndo(null)
  }
  /** The theme's link: to the system's share sheet on a phone, else copied */
  const share = async (id: string) => {
    const theme = themeById(id)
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
  const remove = (id: string) => {
    const before = getAppearance()
    const theme = themeById(id)
    if (!theme) return
    const index = before.ownThemes.indexOf(theme)
    replaceAppearance(deleteTheme(before, theme.id))
    setUndo(null)
    notify(`Deleted the theme "${theme.name}"`, { undo: { run: () => replaceAppearance(restoreTheme(getAppearance(), theme, index, before.own === id)) } })
  }
  /** An own theme's menu: on its card (right-click, or press and hold) and under ⋯ in its panel */
  const themeEntries = (id: string, onRename: () => void): MenuEntry[] => [
    {
      type: 'item',
      label: 'Rename',
      icon: Pencil,
      onSelect: () => {
        holdKeyboard()
        onRename()
      },
    },
    { type: 'item', label: 'Duplicate', icon: Copy, onSelect: () => duplicate(id) },
    { type: 'item', label: canShare() ? 'Share…' : 'Copy link', icon: canShare() ? Share : Link, onSelect: () => void share(id) },
    { type: 'separator' },
    { type: 'item', label: 'Delete', icon: Trash2, destructive: true, onSelect: () => remove(id) },
  ]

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
    replaceAppearance(restoreLook(getAppearance(), undo.appearance))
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

  return { a, mode, setMode, change, choose, pickTheme, newTheme, rename, themeEntries, resetFor, randomizeAction, resetAllAction }
}
