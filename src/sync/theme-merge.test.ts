import { describe, expect, it } from 'vitest'
import type { ThemeRecord } from '@/db/schema'
import { addTheme, changeLook, DEFAULT_APPEARANCE, deleteTheme, ownThemeOf, renameTheme, restoreLook, takeThemes, withTheme, type Appearance, type OwnTheme } from '@/lib/appearance'
import { dbHooks } from './db-store'
import { syncOnce } from './engine'
import { fakeCouch } from './fake-couch'
import { memoryStore } from './memory-store'
import { mergeThemes } from './theme-merge'

// Two devices with a look each, themes carried as sync/themes.ts does it, through the sync engine

let clock = 1000

function device(couch: ReturnType<typeof fakeCouch>['couch']) {
  const { store, table } = memoryStore()
  const d = {
    look: DEFAULT_APPEARANCE,
    base: [] as OwnTheme[],
    /** What themes.ts does: the look and the database brought together */
    merge() {
      const records = [...table('theme').values()] as unknown as ThemeRecord[]
      const merged = mergeThemes(d.base, d.look.ownThemes, records, ++clock)
      for (const record of merged.put) table('theme').set(record.id, record)
      for (const id of merged.remove) table('theme').delete(id)
      d.look = takeThemes(d.look, merged.changed, merged.deleted)
      d.base = merged.base
      return merged
    },
    async sync() {
      d.merge()
      const result = await syncOnce(store, couch, { validate: dbHooks.validate }, { dirty: 'all' })
      d.merge()
      return result
    },
    change: (fn: (a: Appearance) => Appearance) => void (d.look = fn(d.look)),
    names: () => d.look.ownThemes.map((t) => t.name),
    id: (name: string) => d.look.ownThemes.find((t) => t.name === name)!.id,
  }
  return d
}
function pair() {
  const server = fakeCouch()
  return [device(server.couch), device(server.couch)] as const
}

describe('own themes on two devices', () => {
  it('are added together the first time, and each device keeps the theme it uses', async () => {
    const [a, b] = pair()
    a.change((l) => addTheme(l, undefined, 'My theme'))
    b.change((l) => withTheme(addTheme(addTheme(l, undefined, 'My theme'), undefined, 'Paper'), 'tactile'))
    await a.sync()
    await b.sync()
    await a.sync()
    expect(a.names().sort()).toEqual(['My theme', 'My theme', 'Paper'])
    expect(b.names().sort()).toEqual(['My theme', 'My theme', 'Paper'])
    expect(ownThemeOf(a.look)?.name).toBe('My theme')
    expect([b.look.own, b.look.style]).toEqual([null, 'tactile'])
    // Both agree: nothing is written any more
    expect(await a.sync()).toMatchObject({ pulled: 0, pushed: 0 })
    expect(a.merge()).toMatchObject({ changed: [], deleted: [], put: [], remove: [] })
  })

  it('change everywhere, also where they are in use', async () => {
    const [a, b] = pair()
    a.change((l) => addTheme(l, undefined, 'Evening'))
    await a.sync()
    await b.sync()
    b.change((l) => withTheme(l, b.id('Evening')))
    a.change((l) => renameTheme(changeLook(l, { tint: 'sage' }), l.own!, 'Dusk'))
    await a.sync()
    await b.sync()
    expect(ownThemeOf(b.look)).toMatchObject({ name: 'Dusk', tint: 'sage' })
    expect(b.look.tint).toBe('sage')
  })

  it('go everywhere when deleted; where one was in use, a ready-made theme takes over', async () => {
    const [a, b] = pair()
    a.change((l) => addTheme(withTheme(l, 'tactile'), undefined, 'Evening'))
    await a.sync()
    await b.sync()
    b.change((l) => withTheme(l, b.id('Evening')))
    a.change((l) => deleteTheme(l, l.own!))
    await a.sync()
    await b.sync()
    expect(b.names()).toEqual([])
    expect([b.look.own, b.look.style]).toEqual([null, 'tactile'])
    expect(await a.sync()).toMatchObject({ pulled: 0, pushed: 0 })
  })

  it('keep the later of two edits, and an edit over a deletion', async () => {
    const [a, b] = pair()
    a.change((l) => addTheme(l, undefined, 'Evening'))
    await a.sync()
    await b.sync()
    const id = a.id('Evening')
    a.change((l) => renameTheme(l, id, 'First'))
    a.merge()
    b.change((l) => renameTheme(l, id, 'Second'))
    await b.sync()
    await a.sync()
    await b.sync()
    expect([a.names(), b.names()]).toEqual([['Second'], ['Second']])

    a.change((l) => deleteTheme(l, id))
    b.change((l) => renameTheme(l, id, 'Edited'))
    await a.sync()
    await b.sync()
    await a.sync()
    expect([a.names(), b.names()]).toEqual([['Edited'], ['Edited']])
  })

  it('that came in while the app was closed are taken in, and an edit that was not written yet is kept', async () => {
    const [a, b] = pair()
    a.change((l) => addTheme(addTheme(l, undefined, 'One'), undefined, 'Two'))
    await a.sync()
    await b.sync()
    // b changed Two just before it was closed, then a's change of One reached b's database
    b.change((l) => renameTheme(l, b.id('Two'), 'Two here'))
    a.change((l) => renameTheme(l, a.id('One'), 'One there'))
    await a.sync()
    await b.sync()
    await a.sync()
    expect([a.names(), b.names()]).toEqual([['One there', 'Two here'], ['One there', 'Two here']])
  })
})

describe('Undo of Randomize', () => {
  it('takes back the theme that was changed and keeps what arrived since', () => {
    const before = addTheme(DEFAULT_APPEARANCE, undefined, 'Evening')
    const [arrived] = addTheme(DEFAULT_APPEARANCE, undefined, 'From the phone').ownThemes
    const now = takeThemes(changeLook(before, { tint: 'rose' }), [arrived], [])
    const undone = restoreLook(now, before)
    expect(undone.tint).toBe(before.tint)
    expect(undone.ownThemes.map((t) => [t.name, t.tint])).toEqual([['Evening', before.tint], ['From the phone', arrived.tint]])
  })
})

describe('themes and devices from the server', () => {
  it('are checked, and values from a newer version stay in the record', () => {
    const theme = { id: 't1', name: 'Evening', createdAt: 1, updatedAt: 2, texture: 'velvet' }
    expect(dbHooks.validate('theme', theme)).toMatchObject({ texture: 'velvet' })
    expect(dbHooks.validate('theme', { ...theme, updatedAt: 'now' })).toBeNull()
    // Drawn with a default here, which is no edit: nothing is written back
    const merged = mergeThemes([], [], [theme], 5)
    expect(merged.changed[0].texture).toBe('none')
    expect(mergeThemes(merged.base, merged.changed, [theme], 6)).toMatchObject({ changed: [], put: [] })
    expect(dbHooks.validate('device', { id: 'd1', name: 'Pixel', type: 'phone', theme: null, updatedAt: 1 })).toMatchObject({ name: 'Pixel' })
  })
})
