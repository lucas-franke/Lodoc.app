import type { ThemeRecord } from '@/db/schema'
import { parseOwnTheme, themeValues, type OwnTheme } from '@/lib/appearance'

// Own themes are kept twice while sync is on: in this browser's look (localStorage, what is drawn) and as records in
// the database, which sync carries. This brings both together. `base` is what they agreed on last, which tells an edit
// made here from one that came from another device, also when the app was closed in between. Pure, for the tests.

/** Its name and values alone, always in the same order, so two can be compared */
const plain = (theme: OwnTheme): OwnTheme => ({ id: theme.id, name: theme.name, ...themeValues(theme) })
const same = (a: OwnTheme | undefined, b: OwnTheme | undefined) => a === b || (!!a && !!b && JSON.stringify(plain(a)) === JSON.stringify(plain(b)))

export interface ThemeMerge {
  /** To take into the look: new or changed themes, and the ids of deleted ones */
  changed: OwnTheme[]
  deleted: string[]
  /** To write to the database, and the ids to delete there */
  put: ThemeRecord[]
  remove: string[]
  /** What both have afterwards */
  base: OwnTheme[]
}

export function mergeThemes(base: readonly OwnTheme[], look: readonly OwnTheme[], records: readonly ThemeRecord[], now: number): ThemeMerge {
  const byId = <T extends { id: string }>(list: readonly T[]) => new Map(list.map((t) => [t.id, t]))
  const before = byId(base)
  const here = byId(look)
  const stored = byId(records)
  const out: ThemeMerge = { changed: [], deleted: [], put: [], remove: [], base: [] }
  // The look's order, then what is new to it, oldest first
  const arrived = [...records].filter((r) => !here.has(r.id)).sort((a, b) => a.createdAt - b.createdAt)
  for (const id of new Set([...here.keys(), ...arrived.map((r) => r.id), ...before.keys()])) {
    const mine = here.get(id)
    const record = stored.get(id)
    const theirs = record && parseOwnTheme(record)
    let result = mine
    if (!same(mine, theirs)) {
      const agreed = before.get(id)
      // Changed in the database only, or edited there and deleted here (an edit beats a deletion): theirs
      if (same(mine, agreed) || (!mine && theirs && !same(theirs, agreed))) result = theirs
      if (result === theirs) {
        if (theirs) out.changed.push(theirs)
        else out.deleted.push(id)
      } else if (mine) {
        // New ones stay in their order on the other devices. Always later than what it replaces, also when the other device's clock is ahead
        out.put.push({ ...record, ...plain(mine), createdAt: record?.createdAt ?? now + out.put.length, updatedAt: Math.max(now, (record?.updatedAt ?? 0) + 1) })
      } else out.remove.push(id)
    }
    if (result) out.base.push(plain(result))
  }
  return out
}
