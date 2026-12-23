import { describe, expect, it, vi } from 'vitest'
import { createLiveList, patchList } from './live-list'

type Item = { id: string; v: number }

/** A table in memory whose reads can be held back */
function table(...items: Item[]) {
  const rows = new Map(items.map((i) => [i.id, i]))
  let changed: (ids: string[] | null) => void = () => {}
  let hold: Promise<void> = Promise.resolve()
  const source = {
    all: vi.fn(async () => {
      const read = [...rows.values()]
      await hold
      return read
    }),
    some: vi.fn(async (ids: string[]) => {
      const read = ids.map((id) => rows.get(id))
      await hold
      return read
    }),
    watch: (l: typeof changed) => void (changed = l),
  }
  return {
    source,
    put: (item: Item) => (rows.set(item.id, item), changed([item.id])),
    remove: (id: string) => (rows.delete(id), changed([id])),
    replace: (...next: Item[]) => {
      rows.clear()
      for (const i of next) rows.set(i.id, i)
      changed(null)
    },
    /** Reads started from now on wait until this is called */
    holdReads() {
      let release = () => {}
      hold = new Promise((r) => (release = r))
      return release
    },
  }
}

describe('patchList', () => {
  it('changes, adds in id order and removes, and keeps the other objects', () => {
    const a = { id: 'a', v: 1 }
    const next = patchList([a, { id: 'c', v: 1 }, { id: 'd', v: 1 }], ['c', 'b', 'd'], [{ id: 'c', v: 2 }, { id: 'b', v: 1 }, undefined])
    expect(next).toEqual([a, { id: 'b', v: 1 }, { id: 'c', v: 2 }])
    expect(next[0]).toBe(a)
  })
  it('ignores an id that never was in the list and is gone', () => {
    expect(patchList([{ id: 'a', v: 1 }], ['x'], [undefined])).toEqual([{ id: 'a', v: 1 }])
  })
})

describe('createLiveList', () => {
  it('reads everything once for all, and after a change only what changed', async () => {
    const t = table({ id: 'b', v: 1 }, { id: 'a', v: 1 })
    const list = createLiveList(t.source)
    expect(t.source.all).not.toHaveBeenCalled()
    const heard = vi.fn()
    list.subscribe(heard)
    list.subscribe(() => {})
    expect(list.get()).toBeUndefined()
    expect((await list.ready()).map((i) => i.id)).toEqual(['a', 'b'])
    t.put({ id: 'a', v: 2 })
    expect(await list.ready()).toEqual([{ id: 'a', v: 2 }, { id: 'b', v: 1 }])
    t.remove('b')
    expect(await list.ready()).toEqual([{ id: 'a', v: 2 }])
    expect(t.source.all).toHaveBeenCalledTimes(1)
    expect(t.source.some.mock.calls).toEqual([[['a']], [['b']]])
    expect(heard).toHaveBeenCalledTimes(3)
  })

  it("doesn't miss a change while the list is being read", async () => {
    const t = table({ id: 'a', v: 1 })
    const release = t.holdReads()
    const list = createLiveList(t.source)
    const ready = list.ready()
    t.put({ id: 'a', v: 2 })
    t.put({ id: 'b', v: 1 })
    release()
    expect(await ready).toEqual([{ id: 'a', v: 2 }, { id: 'b', v: 1 }])
  })

  it('reads everything again when it is unknown what changed', async () => {
    const t = table({ id: 'a', v: 1 })
    const list = createLiveList(t.source)
    await list.ready()
    t.replace({ id: 'z', v: 1 })
    expect(await list.ready()).toEqual([{ id: 'z', v: 1 }])
  })

  it('passes on an error, and reads again when asked again', async () => {
    const t = table({ id: 'a', v: 1 })
    t.source.all.mockRejectedValueOnce(new Error('closed'))
    const list = createLiveList(t.source)
    await expect(list.ready()).rejects.toThrow('closed')
    expect(() => list.get()).toThrow('closed')
    expect(await list.ready()).toEqual([{ id: 'a', v: 1 }])
  })

  it('keeps the list when a later read fails, and catches up by itself', async () => {
    vi.useFakeTimers()
    try {
      const t = table({ id: 'a', v: 1 })
      const list = createLiveList(t.source)
      list.subscribe(() => {})
      await vi.advanceTimersByTimeAsync(0)
      t.source.some.mockRejectedValueOnce(new Error('connection lost'))
      t.put({ id: 'a', v: 2 })
      await vi.advanceTimersByTimeAsync(0)
      expect(list.get()).toEqual([{ id: 'a', v: 1 }])
      await vi.advanceTimersByTimeAsync(1000)
      expect(list.get()).toEqual([{ id: 'a', v: 2 }])
    } finally {
      vi.useRealTimers()
    }
  })
})
