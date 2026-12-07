import type { DocState, Kind, LocalRecord, LocalStore } from './engine'

/** A LocalStore in memory, for tests: what a device has, without a browser database */
export function memoryStore() {
  const tables = new Map<Kind, Map<string, LocalRecord>>()
  const states = new Map<string, DocState>()
  let seq: string | undefined
  const table = (kind: Kind) => tables.get(kind) ?? tables.set(kind, new Map()).get(kind)!
  const store: LocalStore = {
    atomic: (fn) => fn(),
    get: async (kind, id) => (table(kind).has(id) ? structuredClone(table(kind).get(id)) : undefined),
    all: async (kind) => [...table(kind).values()].map((r) => structuredClone(r)),
    put: async (kind, record) => void table(kind).set(record.id, structuredClone(record)),
    remove: async (kind, id) => void table(kind).delete(id),
    getState: async (key) => states.get(key),
    setState: async (state) => void states.set(state.key, state),
    allStates: async () => [...states.values()],
    getSeq: async () => seq,
    setSeq: async (value) => void (seq = value),
  }
  return { store, table }
}
