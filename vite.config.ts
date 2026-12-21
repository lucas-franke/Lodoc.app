import { createHash } from 'node:crypto'
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import type { ServerResponse } from 'node:http'
import path from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

/** Files from public/ that the offline copy needs besides the build output */
const PUBLIC_FILES = ['favicon.svg', 'favicon.ico', 'manifest.webmanifest', 'android-chrome-192x192.png', 'android-chrome-512x512.png', 'icon-maskable-512.png', 'apple-touch-icon.png', 'favicon-16x16.png', 'favicon-32x32.png']

/**
 * Writes sw.js (the service worker that makes Lodoc work offline) with the list of every built file, and a
 * version derived from them: a new build means a new worker, which replaces the old cache.
 */
function serviceWorker(): Plugin {
  return {
    name: 'lodoc-service-worker',
    apply: 'build',
    generateBundle(_, bundle) {
      const files = [...Object.keys(bundle).filter((f) => !f.endsWith('.map')), ...PUBLIC_FILES]
      const version = createHash('sha256').update(files.sort().join('\n')).digest('hex').slice(0, 12)
      this.emitFile({
        type: 'asset',
        fileName: 'sw.js',
        source: `// Generated at build time (vite.config.ts)
const CACHE = 'lodoc-${version}'
const FILES = ${JSON.stringify(['./', ...files.map((f) => './' + f)])}

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES)).then(() => self.skipWaiting()))
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('lodoc-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  )
})

// Shared from another app (manifest share_target): the share is posted here. It is kept in the
// "share-target" cache and the app opened with ?shared, which reads it from there (lib/collect.ts).
// Handled on the device, so a static host is enough.
async function receiveShare(request) {
  const form = await request.formData()
  const files = form.getAll('shared_files').filter((f) => typeof f !== 'string')
  await caches.delete('share-target')
  const cache = await caches.open('share-target')
  await Promise.all(
    files.map((file, i) =>
      cache.put('shared/' + i, new Response(file, { headers: { 'content-type': file.type || 'application/octet-stream', 'x-name': encodeURIComponent(file.name || '') } })),
    ),
  )
  const field = (name) => String(form.get(name) || '')
  const meta = { title: field('shared_title'), text: field('shared_text'), url: field('shared_url'), files: files.length }
  await cache.put('shared/meta', new Response(JSON.stringify(meta), { headers: { 'content-type': 'application/json' } }))
  return Response.redirect(new URL('./?shared', self.registration.scope).href, 303)
}

// Background Sync / Periodic Background Sync (Chrome on Android): the browser wakes the worker while the app is closed.
// The settings come from the small database the page mirrors them into (src/sync/config-store.ts: same names).
// For now a run only checks that the server can be reached from here and logs it (Settings > Sync shows the log).
function metaDb() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('lodoc-sync-meta', 1)
    request.onupgradeneeded = () => request.result.createObjectStore('kv')
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}
async function metaGet(key) {
  const db = await metaDb()
  try {
    return await new Promise((resolve, reject) => {
      const request = db.transaction('kv', 'readonly').objectStore('kv').get(key)
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
  } finally {
    db.close()
  }
}
async function metaSet(key, value) {
  const db = await metaDb()
  try {
    await new Promise((resolve, reject) => {
      const request = db.transaction('kv', 'readwrite').objectStore('kv').put(value, key)
      request.onsuccess = () => resolve()
      request.onerror = () => reject(request.error)
    })
  } finally {
    db.close()
  }
}
async function backgroundRun(kind) {
  const run = { kind, at: Date.now(), ok: false, status: 0 }
  try {
    const config = await metaGet('config')
    if (!config || !config.enabled) return
    const headers = {}
    if (config.username) headers.Authorization = 'Basic ' + btoa(unescape(encodeURIComponent(config.username + ':' + (config.password || ''))))
    const response = await fetch(config.url.replace(/[/]+$/, '') + '/' + config.db, { headers, credentials: 'omit', cache: 'no-store' })
    run.status = response.status
    run.ok = response.ok
  } catch (error) {
    run.error = String((error && error.message) || error)
  }
  const log = (await metaGet('probe-log').catch(() => [])) || []
  await metaSet('probe-log', [run, ...log].slice(0, 10)).catch(() => undefined)
}
self.addEventListener('sync', (event) => {
  if (event.tag === 'lodoc-sync') event.waitUntil(backgroundRun('sync'))
})
self.addEventListener('periodicsync', (event) => {
  if (event.tag === 'lodoc-pull') event.waitUntil(backgroundRun('periodic'))
})

self.addEventListener('fetch', (event) => {
  const request = event.request
  if (request.method === 'POST' && new URL(request.url).pathname === new URL('./share', self.registration.scope).pathname) {
    event.respondWith(receiveShare(request).catch(() => Response.redirect(new URL('./', self.registration.scope).href, 303)))
    return
  }
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return
  // Pages: the network first (so a new version shows up), the cached app when offline
  // The website beside the app (changelog/, docs/, about/ and their files in _astro/) and the components page: from the network, and a
  // copy is kept as they are visited, so a page seen once also opens offline
  const inSite = /^(changelog|docs|about|impressum|_astro|components)(\\/|$)/.test(new URL(request.url).pathname.slice(new URL(self.registration.scope).pathname.length))
  if (inSite) {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone()
            event.waitUntil(caches.open('site-pages').then((cache) => cache.put(request, copy)))
          }
          return response
        })
        .catch(async () => (await caches.match(request, { ignoreVary: true })) || Response.error()),
    )
    return
  }
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).catch(async () =>
        (await caches.match(request, { ignoreSearch: true, ignoreVary: true })) || (await caches.match('./', { ignoreVary: true })) || (await caches.match('./index.html', { ignoreVary: true })) || Response.error(),
      ),
    )
    return
  }
  // Built files have content hashes in their names, so the cached copy is always right (whatever Vary says)
  event.respondWith(caches.match(request, { ignoreVary: true }).then((hit) => hit || fetch(request)))
})
`,
      })
    },
  }
}

/** The website's paths (site/, Astro) beside the app, as in the build (scripts/merge-site.mjs) */
const SITE_PATHS = /^\/(?:about|docs|changelog|impressum|_astro)(?:\/|$)/
/** Changes here change the website: its own files, and what it takes from the app (tokens.css, lib/appearance…) */
const SITE_SOURCES = /^(?:site\/(?!dist\/|\.astro\/|node_modules\/)|src\/styles\/|src\/lib\/)/

/** Where website tabs listen for a rebuild during development */
const RELOAD_EVENTS = '/__lodoc-site-events'

const CONTENT_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json',
  '.xml': 'application/xml',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
}

/**
 * Builds of the website one at a time, also across dev servers (two running at once would write into the same
 * site/dist and Astro's cache together and break each other's build). A lock left by a server that was killed
 * mid-build counts as gone after two minutes.
 */
async function withBuildLock(run: () => Promise<void>) {
  const lock = path.join(import.meta.dirname, 'site/node_modules/.lodoc-site-build.lock')
  // On a fresh checkout Astro hasn't made site/node_modules yet: without it mkdir fails at once, again and again
  mkdirSync(path.dirname(lock), { recursive: true })
  for (;;) {
    try {
      mkdirSync(lock)
      break
    } catch {
      try {
        if (Date.now() - statSync(lock).mtimeMs > 120_000) rmSync(lock, { recursive: true, force: true })
      } catch {
        // Just released: try again at once
        continue
      }
      await new Promise((resolve) => setTimeout(resolve, 300))
    }
  }
  try {
    await run()
  } finally {
    rmSync(lock, { recursive: true, force: true })
  }
}

/**
 * During development, the website on the app's own server, at the paths it has on lodoc.app (/about/, /docs/,
 * /changelog/), so its links to the app and the app's links to it work as they do there. Astro's own dev server can't
 * share a port with the app's: both serve their scripts at /src/… and /@vite/…. So the website is built (as for a
 * release, into site/dist) when the server starts and again whenever it changes, in the background, and served from
 * there; open website tabs reload once it is rebuilt.
 */
function siteDev(): Plugin {
  const root = import.meta.dirname
  const dist = path.join(root, 'site/dist')
  return {
    name: 'lodoc-site-dev',
    apply: 'serve',
    // The built website is no source of the app: writing it must not reload the app's tabs
    config: () => ({ server: { watch: { ignored: ['**/site/dist/**', '**/site/.astro/**'] } } }),
    configureServer(server) {
      // Open website tabs, told when the website is rebuilt (server-sent events: the app's own live reload
      // doesn't reach these pages)
      const tabs = new Set<ServerResponse>()
      let current: Promise<void> | null = null
      let again = false
      const runBuild = () =>
        withBuildLock(() => new Promise<void>((resolve) => {
          const started = Date.now()
          const child = spawn(process.execPath, [path.join(root, 'node_modules/astro/bin/astro.mjs'), 'build', '--root', 'site'], {
            cwd: root,
            stdio: ['ignore', 'ignore', 'pipe'],
          })
          let errors = ''
          child.stderr.on('data', (chunk: Buffer) => (errors += chunk))
          child.on('close', (code) => {
            if (code === 0) server.config.logger.info(`website built (${Date.now() - started} ms)`, { timestamp: true })
            else server.config.logger.error(`website build failed:\n${errors.trim()}`, { timestamp: true })
            for (const tab of tabs) tab.write('data: built\n\n')
            resolve()
          })
        }))
      // One build at a time; changes during a build start one more after it
      const build = (): Promise<void> => {
        if (current) {
          again = true
          return current
        }
        current = runBuild().then(() => {
          current = null
          if (again) {
            again = false
            return build()
          }
        })
        return current
      }
      void build()

      let timer: ReturnType<typeof setTimeout> | undefined
      server.watcher.on('all', (_event, file) => {
        if (!SITE_SOURCES.test(path.relative(root, file).replaceAll('\\', '/'))) return
        clearTimeout(timer)
        timer = setTimeout(() => void build(), 150)
      })

      server.middlewares.use(async (req, res, next) => {
        if ((req.method !== 'GET' && req.method !== 'HEAD') || !req.url) return next()
        let pathname: string
        try {
          pathname = decodeURIComponent(new URL(req.url, 'http://x').pathname)
        } catch {
          return next()
        }
        if (pathname === RELOAD_EVENTS) {
          res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store' })
          res.write(': connected\n\n')
          tabs.add(res)
          res.on('close', () => tabs.delete(res))
          return
        }
        if (!SITE_PATHS.test(pathname)) return next()
        // A page asked for while the website is being built waits for it
        if (current) await current
        // Folders end in a slash, as on the host (trailingSlash: 'always')
        if (!path.extname(pathname) && !pathname.endsWith('/')) {
          res.statusCode = 301
          res.setHeader('location', pathname + '/' + (req.url.split('?')[1] ? '?' + req.url.split('?')[1] : ''))
          return res.end()
        }
        const file = path.join(dist, pathname.endsWith('/') ? pathname + 'index.html' : pathname)
        if (!file.startsWith(dist + path.sep)) return next()
        let body: Buffer
        try {
          body = await readFile(file)
        } catch {
          res.statusCode = 404
          res.setHeader('content-type', CONTENT_TYPES['.txt'])
          return res.end(existsSync(dist) ? `Not in the website: ${pathname}` : 'The website could not be built; see the terminal.')
        }
        const ext = path.extname(file)
        res.setHeader('content-type', CONTENT_TYPES[ext] ?? 'application/octet-stream')
        res.setHeader('cache-control', 'no-store')
        if (ext !== '.html') return res.end(body)
        // Reloads the page once the website is rebuilt
        const reload = `<script>new EventSource('${RELOAD_EVENTS}').onmessage = () => location.reload()</script>`
        res.end(body.toString('utf8').replace('</head>', reload + '</head>'))
      })
    },
  }
}

/**
 * The newest release in the changelog (site/src/content/changelog), shown in the app's Lodoc menu: so the
 * version the app says it is and the changelog can't drift apart.
 */
function latestRelease() {
  const dir = path.resolve(import.meta.dirname, 'site/src/content/changelog')
  const releases = readdirSync(dir)
    .filter((f) => f.endsWith('.md'))
    .map((f) => {
      const text = readFileSync(path.join(dir, f), 'utf8')
      return { version: /^version:\s*['"]?([^'"\n]+)/m.exec(text)?.[1] ?? '', date: /^date:\s*(\S+)/m.exec(text)?.[1] ?? '' }
    })
    .sort((a, b) => b.version.localeCompare(a.version, 'en', { numeric: true }))
  return releases[0] ?? { version: '', date: '' }
}

// https://vite.dev/config/
export default defineConfig({
  // Relative asset paths, so the build works under https://<user>.github.io/<repo>/ as well as at a domain root
  base: './',
  plugins: [react(), tailwindcss(), serviceWorker(), siteDev()],
  define: {
    __LODOC_RELEASE__: JSON.stringify(latestRelease()),
    // Whether the website has an Impressum to link to (site/src/lib/imprint.ts)
    __LODOC_IMPRINT__: JSON.stringify(Boolean(process.env.IMPRINT_ADDRESS?.trim())),
  },
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, './src'),
    },
  },
})
