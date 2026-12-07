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

  async function request(path: string, init: RequestInit & { json?: unknown } = {}): Promise<Response> {
    const headers = new Headers(init.headers)
    if (!headers.has('Accept')) headers.set('Accept', 'application/json')
    if (auth) headers.set('Authorization', auth)
    let body = init.body
    if (init.json !== undefined) {
      headers.set('Content-Type', 'application/json')
      body = JSON.stringify(init.json)
    }
    let response: Response
    try {
      // The credentials go in the header, never in cookies: works across sites, also in Safari
      response = await fetchImpl(base + path, { ...init, body, headers, credentials: 'omit' })
    } catch (error) {
      if ((error as Error)?.name === 'AbortError') throw error
      throw new CouchError(0, 'network', navigator.onLine === false ? 'You are offline' : 'The server could not be reached. Check the address, that this device trusts its certificate, and that it allows this site (CORS)')
    }
    return response
  }

  async function json<T>(path: string, init: RequestInit & { json?: unknown } = {}, accept: number[] = []): Promise<T> {
    const response = await request(path, init)
    if (!response.ok && !accept.includes(response.status)) {
      const body = (await response.json().catch(() => ({}))) as { error?: string; reason?: string }
      throw new CouchError(response.status, body.error ?? '', body.reason ?? '')
    }
    return (await response.json()) as T
  }

  return {
    /** The database's info; throws a CouchError when it can't be reached or read */
    info: () => json<{ db_name: string; doc_count: number; update_seq: string }>(''),

    /** Creates the database if it is missing (needs an admin account; otherwise it must exist already) */
    async ensure() {
      const response = await request('')
      if (response.ok) return
      if (response.status !== 404) {
        const body = (await response.json().catch(() => ({}))) as { error?: string; reason?: string }
        throw new CouchError(response.status, body.error ?? '', body.reason ?? '')
      }
      await json('', { method: 'PUT' }, [412])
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
      return json<ChangesResult>(`/_changes?${params}`, { signal: options.signal })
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
  }
}
