import { afterEach, describe, expect, it, vi } from 'vitest'
import { ANSWER_TIMEOUT, CouchError, createCouch } from './couch'

// A server that never answers (as when the browser's question about the local network is left open)
const silent = (async (_input: RequestInfo | URL, init: RequestInit = {}) =>
  new Promise<Response>((_resolve, reject) => {
    init.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')))
  })) as typeof fetch

describe('the CouchDB client', () => {
  afterEach(() => void vi.useRealTimers())

  it('gives up on a server that does not answer', async () => {
    vi.useFakeTimers()
    const couch = createCouch({ url: 'https://couch.test', db: 'lodoc' }, silent)
    const info = couch.info().catch((error: unknown) => error)
    await vi.advanceTimersByTimeAsync(ANSWER_TIMEOUT)
    const error = await info
    expect(error).toBeInstanceOf(CouchError)
    expect(error).toMatchObject({ status: 0, error: 'timeout' })
    expect((error as Error).message).toMatch(/local network/)
  })

  it('lets the caller cancel, as an AbortError', async () => {
    const couch = createCouch({ url: 'https://couch.test', db: 'lodoc' }, silent)
    const controller = new AbortController()
    const ensure = couch.ensure(controller.signal).catch((error: unknown) => error)
    controller.abort()
    expect(await ensure).toMatchObject({ name: 'AbortError' })
  })

  it('waits as long as a long poll is meant to', async () => {
    vi.useFakeTimers()
    const couch = createCouch({ url: 'https://couch.test', db: 'lodoc' }, silent)
    let settled = false
    const changes = couch.changes({ longpoll: true, timeout: 50_000 }).catch(() => (settled = true))
    await vi.advanceTimersByTimeAsync(50_000)
    expect(settled).toBe(false)
    await vi.advanceTimersByTimeAsync(20_000)
    await changes
    expect(settled).toBe(true)
  })
})
