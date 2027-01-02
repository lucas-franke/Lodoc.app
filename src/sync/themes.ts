import { liveQuery } from 'dexie'
import { db } from '@/db/db'
import { onDeviceRenamed, thisDevice } from '@/db/device'
import type { DeviceRecord } from '@/db/schema'
import { getAppearance, onAppearanceChange, replaceAppearance, updateFromSync } from '@/hooks/useAppearance'
import { ownThemeOf, parseOwnTheme, restoreTheme, styleOf, takeThemes, type OwnTheme } from '@/lib/appearance'
import { notify } from '@/lib/notify'
import { registerFlush } from '@/lib/pending-saves'
import { mergeThemes } from './theme-merge'

// Own themes on all devices. The look is drawn from localStorage, so it is there before the first frame; sync works on
// the database. While sync is on, this carries themes between the two: a theme made or changed here is written to the
// database (from where the engine sends it), and one that came in is taken into the look. Which theme is in use, light
// or dark, the text size and the sidebar stay each device's own.

/** What the look and the database agreed on last (theme-merge.ts), kept over a reload */
const BASE_KEY = 'lodoc:sync:themes'
/** A slider or the dice change a theme many times in a row: written once it is quiet */
const DELAY = 500
/** How often a device says again which theme it uses, so one that is gone can be told */
const DEVICE_AGAIN = 7 * 86_400_000

function readBase(): OwnTheme[] {
  try {
    const saved = JSON.parse(localStorage.getItem(BASE_KEY) ?? '[]') as Record<string, unknown>[]
    return saved.map(parseOwnTheme)
  } catch {
    return []
  }
}

let base: OwnTheme[] = []
let stop: (() => void) | null = null
let timer: number | undefined
let queue: Promise<void> = Promise.resolve()

/** One at a time: each starts from what the one before it left */
function merge(): Promise<void> {
  window.clearTimeout(timer)
  timer = undefined
  queue = queue.then(mergeOnce).catch(() => undefined)
  return queue
}

async function mergeOnce() {
  if (!stop) return
  const merged = await db.transaction('rw', db.themes, async () => {
    const result = mergeThemes(base, getAppearance().ownThemes, await db.themes.toArray(), Date.now())
    if (result.put.length) await db.themes.bulkPut(result.put)
    if (result.remove.length) await db.themes.bulkDelete(result.remove)
    return result
  })
  base = merged.base
  const before = getAppearance()
  if (merged.changed.length || merged.deleted.length) updateFromSync((a) => takeThemes(a, merged.changed, merged.deleted))
  try {
    localStorage.setItem(BASE_KEY, JSON.stringify(base))
  } catch {
    // no storage left: compared with the last one that was saved
  }
  const gone = ownThemeOf(before)
  if (gone && merged.deleted.includes(gone.id)) {
    notify(`"${gone.name}" was deleted on another device. You now have ${styleOf(before.style).name}.`, {
      undo: { run: () => replaceAppearance(restoreTheme(getAppearance(), gone, before.ownThemes.indexOf(gone))) },
    })
  }
  await sayTheme()
}

/** Which own theme this device uses, for the others to show */
async function sayTheme() {
  const { id, name, type } = thisDevice()
  const theme = getAppearance().own
  const known = await db.devices.get(id)
  if (known && known.name === name && known.theme === theme && Date.now() - known.updatedAt < DEVICE_AGAIN) return
  await db.devices.put({ id, name, type, theme, updatedAt: Date.now() } satisfies DeviceRecord)
}

const soon = () => {
  window.clearTimeout(timer)
  timer = window.setTimeout(() => void merge(), DELAY)
}

export function startThemeSync() {
  if (stop) return
  base = readBase()
  // What came from the server, in this tab, another one, or while the app was closed (the service worker)
  const arrivals = liveQuery(() => db.themes.toArray()).subscribe({ next: () => void merge(), error: () => undefined })
  const ends = [onAppearanceChange(soon), onDeviceRenamed(soon), registerFlush(() => (timer ? merge() : undefined)), () => arrivals.unsubscribe()]
  stop = () => ends.forEach((end) => end())
}

/** Themes stay, here and on the other devices; only the connection ends */
export function stopThemeSync() {
  stop?.()
  stop = null
  window.clearTimeout(timer)
  timer = undefined
}
