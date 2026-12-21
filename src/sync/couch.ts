// A small client for the parts of CouchDB's HTTP API that sync needs (the same API Obsidian's LiveSync and PouchDB
// replicate over): the database itself, its changes feed, bulk writes and attachments. No library: fetch is enough,
// and it keeps the app free of PouchDB and its Node polyfills.

export interface CouchConfig {
  /** The server, e.g. https://couch.example.ts.net */
  url: string
  /** The database the notes live in */
  db: string
  username?: string
  password?: string
}

export interface CouchDoc {
  _id: string
  _rev?: string
  _deleted?: boolean
  _attachments?: Record<string, { content_type?: string; data?: string; stub?: boolean; length?: number; digest?: string }>
  [key: string]: unknown
}

export interface Change {
  id: string
  seq: string
  changes: { rev: string }[]
  deleted?: boolean
  doc?: CouchDoc
}

export interface ChangesResult {
  results: Change[]
  last_seq: string
  pending?: number
}

export interface BulkResult {
  id: string
  rev?: string
  ok?: boolean
  error?: string
  reason?: string
}

export class CouchError extends Error {
  readonly status: number
  readonly error: string
  readonly reason: string
  constructor(status: number, error: string, reason: string) {
    super(describe(status, error, reason))
    this.name = 'CouchError'
    this.status = status
    this.error = error
    this.reason = reason
  }
}

/** A message for a person, not a status code */
function describe(status: number, error: string, reason: string) {
  if (status === 401) return 'The server did not accept the name or password'
  if (status === 403) return `Not allowed on this database${reason ? `: ${reason}` : ''}`
  if (status === 404) return 'The database does not exist on the server'
  if (status === 0) return reason || 'The server could not be reached'
  return `${error || 'Error'} (${status})${reason ? `: ${reason}` : ''}`
}

const UNREACHABLE = 'The server could not be reached. Check the address, that this device trusts its certificate, and that it allows this site (CORS)'
const NO_ANSWER =
  'The server did not answer. If the browser asked about access to devices on your local network, allow it (the question can hide behind the address bar). Otherwise check the address, that this device trusts the server’s certificate, and that it allows this site (CORS)'

/** How long a request waits for the server's answer to begin: reads soon give up, writes (which may carry images) don't */
export const ANSWER_TIMEOUT = 20_000
const waitsFor = (method = 'GET') => (method === 'GET' || method === 'HEAD' ? ANSWER_TIMEOUT : 0)

/** A signal that aborts when any of the given ones does (AbortSignal.any, where the browser has it) */
export function anySignal(signals: AbortSignal[]): AbortSignal {
  if ('any' in AbortSignal) return AbortSignal.any(signals)
  const controller = new AbortController()
  for (const s of signals) {
    if (s.aborted) {
      controller.abort(s.reason)
      break
    }
    s.addEventListener('abort', () => controller.abort(s.reason), { once: true })
  }
  return controller.signal
}

function basicAuth(username: string, password: string) {
  const bytes = new TextEncoder().encode(`${username}:${password}`)
  let binary = ''
  for (const b of bytes) binary += String.fromCharCode(b)
  return `Basic ${btoa(binary)}`
}

export type Couch = ReturnType<typeof createCouch>

export function createCouch(config: CouchConfig, fetchImpl: typeof fetch = (...args) => fetch(...args)) {
  const server = config.url.trim().replace(/\/+$/, '')
  const base = `${server}/${encodeURIComponent(config.db.trim())}`
  const auth = config.username ? basicAuth(config.username, config.password ?? '') : undefined

  async function request(path: string, init: RequestInit & { json?: unknown; timeout?: number } = {}): Promise<Response> {
    const { json: payload, timeout = waitsFor(init.method), ...rest } = init
    const headers = new Headers(rest.headers)
    if (!headers.has('Accept')) headers.set('Accept', 'application/json')
    if (auth) headers.set('Authorization', auth)
    let body = rest.body
    if (payload !== undefined) {
      headers.set('Content-Type', 'application/json')
      body = JSON.stringify(payload)
    }
    // No answer at all (a prompt of the browser's left open, a server that swallows the request): give up after a
    // while instead of waiting for good. Only until the answer starts: a large download may take as long as it needs.
    const timer = new AbortController()
    let timedOut = false
    const clock = timeout ? globalThis.setTimeout(() => ((timedOut = true), timer.abort()), timeout) : undefined
    const signal = rest.signal ? anySignal([rest.signal, timer.signal]) : timer.signal
    let response: Response
    try {
      // The credentials go in the header, never in cookies: works across sites, also in Safari
      response = await fetchImpl(base + path, { ...rest, body, headers, signal, credentials: 'omit' })
    } catch (error) {
      if (timedOut) throw new CouchError(0, 'timeout', NO_ANSWER)
      if ((error as Error)?.name === 'AbortError') throw error
      throw new CouchError(0, 'network', navigator.onLine === false ? 'You are offline' : UNREACHABLE)
    } finally {
      globalThis.clearTimeout(clock)
    }
    return response
  }

  async function json<T>(path: string, init: RequestInit & { json?: unknown; timeout?: number } = {}, accept: number[] = []): Promise<T> {
    const response = await request(path, init)
    if (!response.ok && !accept.includes(response.status)) {
      const body = (await response.json().catch(() => ({}))) as { error?: string; reason?: string }
      throw new CouchError(response.status, body.error ?? '', body.reason ?? '')
    }
    return (await response.json()) as T
  }

  return {
    /** The database's info; throws a CouchError when it can't be reached or read */
    info: (signal?: AbortSignal) => json<{ db_name: string; doc_count: number; update_seq: string }>('', { signal }),

    /** Creates the database if it is missing (needs an admin account; otherwise it must exist already) */
    async ensure(signal?: AbortSignal) {
      const response = await request('', { signal })
      if (response.ok) return
      if (response.status !== 404) {
        const body = (await response.json().catch(() => ({}))) as { error?: string; reason?: string }
        throw new CouchError(response.status, body.error ?? '', body.reason ?? '')
      }
      await json('', { method: 'PUT', signal }, [412])
    },

    /** One page of the changes feed after `since`, with the documents (attachments as stubs) */
    changes(options: { since?: string; limit?: number; includeDocs?: boolean; longpoll?: boolean; timeout?: number; signal?: AbortSignal }) {
      const params = new URLSearchParams({ style: 'main_only' })
      if (options.since) params.set('since', options.since)
      if (options.limit) params.set('limit', String(options.limit))
      if (options.includeDocs) params.set('include_docs', 'true')
      if (options.longpoll) {
        params.set('feed', 'longpoll')
        params.set('timeout', String(options.timeout ?? 50000))
      }
      // A long poll is meant to wait: its own timeout, and a little longer for the answer
      return json<ChangesResult>(`/_changes?${params}`, { signal: options.signal, timeout: options.longpoll ? (options.timeout ?? 50000) + 15000 : undefined })
    },

    /** Writes documents; each is either saved or answered with an error (a conflict when its _rev is not the latest) */
    bulkDocs: (docs: CouchDoc[]) => json<BulkResult[]>('/_bulk_docs', { method: 'POST', json: { docs } }),

    /** The newest revision of a document, or null if there is none (or it was deleted) */
    async get(id: string): Promise<CouchDoc | null> {
      const response = await request(`/${encodeURIComponent(id)}`)
      if (response.status === 404) return null
      if (!response.ok) {
        const body = (await response.json().catch(() => ({}))) as { error?: string; reason?: string }
        throw new CouchError(response.status, body.error ?? '', body.reason ?? '')
      }
      return (await response.json()) as CouchDoc
    },

    /** The bytes of an attachment */
    async attachment(id: string, name: string, rev?: string): Promise<Blob> {
      const response = await request(`/${encodeURIComponent(id)}/${encodeURIComponent(name)}${rev ? `?rev=${encodeURIComponent(rev)}` : ''}`, {
        headers: { Accept: '*/*' },
      })
      if (!response.ok) {
        const body = (await response.json().catch(() => ({}))) as { error?: string; reason?: string }
        throw new CouchError(response.status, body.error ?? '', body.reason ?? '')
      }
      return response.blob()
    },

    /** Saves one document; a CouchError with status 409 when it exists already (or `_rev` is not the latest) */
    put: (doc: CouchDoc) => json<{ id: string; rev: string }>(`/${encodeURIComponent(doc._id)}`, { method: 'PUT', json: doc }),

    /** Stores bytes as an attachment of a document (created if missing; `rev` is needed when it exists) */
    putAttachment: (id: string, name: string, data: Blob, rev?: string) =>
      json<{ id: string; rev: string }>(`/${encodeURIComponent(id)}/${encodeURIComponent(name)}${rev ? `?rev=${encodeURIComponent(rev)}` : ''}`, {
        method: 'PUT',
        body: data,
        headers: { 'Content-Type': data.type || 'application/octet-stream' },
      }),

    /** The documents whose ids lie between `start` and `end` (attachments as stubs) */
    async allDocs(start: string, end: string): Promise<CouchDoc[]> {
      const params = new URLSearchParams({ startkey: JSON.stringify(start), endkey: JSON.stringify(end), include_docs: 'true' })
      const result = await json<{ rows: { id: string; doc?: CouchDoc }[] }>(`/_all_docs?${params}`)
      return result.rows.flatMap((row) => (row.doc ? [row.doc] : []))
    },
  }
}
