/** Where a live list reads from. `watch` reports the ids that were written or deleted, or null when it can't tell which. */
export type LiveListSource<T> = {
  all(): Promise<T[]>
  some(ids: string[]): Promise<(T | undefined)[]>
  watch(changed: (ids: string[] | null) => void): void
}

const byId = (a: { id: string }, b: { id: string }) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)

/** The list with these ids read again: changed, new (in id order) or gone. What didn't change stays the same object. */
export function patchList<T extends { id: string }>(items: T[], ids: string[], found: (T | undefined)[]): T[] {
  const fresh = new Map(ids.map((id, i) => [id, found[i]]))
  const next = items.flatMap((item) => {
    if (!fresh.has(item.id)) return [item]
    const now = fresh.get(item.id)
    fresh.delete(item.id)
    return now ? [now] : []
  })
  const added = [...fresh.values()].filter((item) => item !== undefined)
  return added.length ? [...next, ...added].sort(byId) : next
}

/**
 * All records of a table, kept in memory for everyone who shows them: read once, when first needed, and after a change
 * only what changed is read again. Reads run one after another, so an older one never overwrites a newer one.
 */
export function createLiveList<T extends { id: string }>(source: LiveListSource<T>) {
  let items: T[] | undefined
  let error: unknown
  let started = false
  let everything = false
  let changed = new Set<string>()
  let running: Promise<void> | null = null
  let retryIn = 1000
  const listeners = new Set<() => void>()

  const read = async () => {
    while (everything || changed.size) {
      const ids = everything || !items ? null : [...changed]
      everything = false
      changed = new Set()
      try {
        items = ids && items ? patchList(items, ids, await source.some(ids)) : (await source.all()).sort(byId)
        error = undefined
        retryIn = 1000
      } catch (e) {
        error = e
        everything = true
        // What is shown may be out of date now: tried again a little later (without a list yet, whoever asks gets the error)
        if (items) {
          setTimeout(run, retryIn)
          retryIn = Math.min(retryIn * 2, 60_000)
        }
        break
      } finally {
        listeners.forEach((l) => l())
      }
    }
    // Right here, not in a later step: a change that comes in between would find it still running
    running = null
  }
  const run = () => {
    if (!running && (everything || changed.size)) running = read()
  }
  const start = () => {
    if (started) return
    started = true
    // Watching first, so a change while the list is being read isn't missed
    source.watch((ids) => {
      if (ids) for (const id of ids) changed.add(id)
      else everything = true
      run()
    })
    everything = true
    run()
  }

  return {
    subscribe(listener: () => void) {
      listeners.add(listener)
      start()
      return () => void listeners.delete(listener)
    },
    /** The list as it is now, undefined until it was read. Shared: not to be changed by whoever gets it. */
    get(): T[] | undefined {
      if (!items && error) throw error
      return items
    },
    /** The list once it is up to date with everything written so far */
    async ready(): Promise<T[]> {
      start()
      if (error) run()
      while (running) await running
      if (!items) throw error
      return items
    },
  }
}
