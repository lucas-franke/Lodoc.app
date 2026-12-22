// The website's screenshots, in light and dark, taken from the running app with the same sample notes every time, without
// the Gradient, so the pictures stay calm on their stage. The About page has the block menu and the search (Ctrl+K) up close and a
// board, in each of the three themes (about/<name>-<theme>-<mode>.webp, site/src/components/Shot.astro); the docs and the
// picture shown when the page is shared (the Overview) are in Friendly, as PNG. The docs also have the welcome screen, the
// Collected note on a phone, and, as JPEG, Settings, Appearance with a sage tint and two own themes. It is morning in all of
// them, whenever they are taken.
//
//   npm run dev                                   (the app, on http://localhost:5173)
//   npm run screenshots:site [-- app url]         (in another terminal)
//
// THEMES=quiet (or several, with commas) takes only those: one run for each at the same time is about three times as fast.
//
// ONLY=blocks (an `about` name below, or several) takes only those pictures.
//
// It drives a Chromium through the DevTools protocol, so it needs no extra package: set CHROME to its path, or it
// uses Playwright's Chromium if one is installed. It uses a profile of its own, so your notes are never touched.
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'

const APP = process.argv[2] ?? 'http://localhost:5173/'
// OUT: another folder to write them to (with about/ and docs/img/ in it), to look at them first
const SITE = process.env.OUT ?? resolve(import.meta.dirname, '../site/public')
/** `file`: in Friendly, as PNG. `about`: for the About page, in every theme;
    `closeUp` gets the view ready and says which part of it to take */
const SHOTS = [
  { file: 'about/overview', hash: '#/', ready: '[data-overview-pad] .bn-block-content[data-content-type="checkListItem"]' },
  { file: 'docs/img/editor', hash: '#/note/shot-plan', ready: '.bn-block-content', prepare: openSlashMenu, about: 'blocks', closeUp: () => blocksCloseUp() },
  { file: 'docs/img/board', hash: '#/board/shot-board', ready: '.react-flow__node', about: 'board' },
  // What it finds, of every kind, and what it can do
  { hash: '#/', ready: '[data-overview-pad]', about: 'search', closeUp: () => searchFor('launch')() },
  { hash: '#/', ready: '[data-overview-pad]', about: 'commands', closeUp: () => searchFor('new')() },
]

const ONLY = process.env.ONLY?.split(',')
const THEMES = (process.env.THEMES ?? 'friendly,tactile,quiet').split(',')

function findChrome() {
  if (process.env.CHROME) return process.env.CHROME
  const roots = [join(homedir(), 'AppData/Local/ms-playwright'), join(homedir(), '.cache/ms-playwright'), join(homedir(), 'Library/Caches/ms-playwright')]
  for (const root of roots) {
    if (!existsSync(root)) continue
    for (const dir of readdirSync(root).filter((d) => /^chromium-\d+$/.test(d)).sort().reverse()) {
      for (const exe of ['chrome-win64/chrome.exe', 'chrome-win/chrome.exe', 'chrome-linux/chrome', 'chrome-mac/Chromium.app/Contents/MacOS/Chromium']) {
        if (existsSync(join(root, dir, exe))) return join(root, dir, exe)
      }
    }
  }
  throw new Error('No Chromium found: set CHROME to its path')
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const profile = mkdtempSync(join(tmpdir(), 'lodoc-shots-'))
const port = 9300 + Math.floor(Math.random() * 600)
const chrome = spawn(findChrome(), ['--headless=new', '--hide-scrollbars', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, 'about:blank'], { stdio: 'ignore' })

let target
for (let i = 0; i < 100 && !target; i++) {
  try {
    target = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === 'page')
  } catch {}
  if (!target) await wait(100)
}
const ws = new WebSocket(target.webSocketDebuggerUrl)
await new Promise((r) => ws.addEventListener('open', r))
let nextId = 0
const pending = new Map()
ws.addEventListener('message', (e) => {
  const m = JSON.parse(e.data)
  if (m.id && pending.has(m.id)) {
    pending.get(m.id)(m)
    pending.delete(m.id)
  }
})
const send = (method, params = {}) =>
  new Promise((resolve, reject) => {
    const id = ++nextId
    pending.set(id, (m) => (m.error ? reject(new Error(`${method}: ${m.error.message}`)) : resolve(m.result)))
    ws.send(JSON.stringify({ id, method, params }))
  })
const evaluate = async (expression) => {
  const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text)
  return r.result.value
}

/** Runs in the page: empties the database and fills it with the sample notes, folders and board */
async function seed(mode, theme) {
  const { db } = await import('/src/db/db.ts')
  const { addTheme, changeLook, DEFAULT_APPEARANCE, withTheme } = await import('/src/lib/appearance.ts')
  const { samplePicture } = await import('/src/gallery/samples.ts')
  const now = Date.now()
  const hour = 3600_000
  const t = (text, styles = {}) => ({ type: 'text', text, styles })
  const line = (type, text, props = {}) => ({ id: crypto.randomUUID(), type, props, content: typeof text === 'string' ? [t(text)] : text, children: [] })
  const note = (id, title, content, extra = {}) => ({ id, title, content, folderId: null, order: 0, favorite: false, pinned: false, tags: [], createdAt: now - 96 * hour, updatedAt: now - 3 * hour, ...extra })

  await Promise.all(db.tables.map((table) => table.clear()))
  await db.folders.bulkAdd([
    { id: 'shot-work', name: 'Work', parentId: null, order: 0, createdAt: now - 200 * hour },
    { id: 'shot-launch', name: 'Product launch', parentId: 'shot-work', order: 0, createdAt: now - 150 * hour },
    { id: 'shot-home', name: 'Home', parentId: null, order: 1, createdAt: now - 200 * hour },
    { id: 'shot-travel', name: 'Travel', parentId: null, order: 2, createdAt: now - 200 * hour },
    { id: 'shot-reading', name: 'Reading', parentId: null, order: 3, createdAt: now - 200 * hour },
  ])
  const lofoten = await samplePicture('lofoten')
  const sunset = await samplePicture('sunset')
  await db.assets.bulkAdd([
    { id: 'shot-lofoten', blob: lofoten, mimeType: 'image/png', name: 'lofoten.png', width: 640, height: 480, createdAt: now },
    { id: 'shot-sunset', blob: sunset, mimeType: 'image/png', name: 'reine.png', width: 640, height: 480, createdAt: now },
  ])
  await db.notes.bulkAdd([
    note(
      'shot-plan',
      'Launch plan',
      [
        line('heading', 'Goals', { level: 2 }),
        line('bulletListItem', [t('Ship the new onboarding to everyone by '), t('November 14', { bold: true })]),
        line('bulletListItem', 'Halve the time to the first note'),
        line('heading', 'Timeline', { level: 2 }),
        line('numberedListItem', 'Freeze the copy'),
        line('numberedListItem', 'Beta for 200 people'),
        line('numberedListItem', 'Launch post and newsletter'),
        line('heading', 'Open questions', { level: 2 }),
        line('checkListItem', 'Pricing page wording', { checked: true }),
        line('checkListItem', 'Who writes the release notes?'),
        line('paragraph', ''),
        // More below, so the page can scroll until the block menu has room under its line (openSlashMenu)
        ...['Beta group', 'Newsletter', 'Press list', 'Screenshots', 'Demo video', 'Thank-you note'].map((text) => line('bulletListItem', text)),
        line('quote', 'Calm and clear is better than fast.'),
      ],
      { folderId: 'shot-launch', cover: { gradient: 'sunrise' }, tags: ['launch', 'work'], updatedAt: now - 60_000 },
    ),
    note(
      'shot-sync',
      'Weekly sync, Oct 27',
      [
        line('heading', 'Agenda', { level: 3 }),
        line('bulletListItem', 'Beta feedback'),
        line('bulletListItem', 'Hiring update'),
        line('heading', 'Action items', { level: 3 }),
        line('checkListItem', 'Send the beta survey', { checked: true }),
        line('checkListItem', 'Book the room for the offsite', { checked: true }),
        line('checkListItem', 'Draft the launch post'),
        line('checkListItem', 'Pick the beta group'),
      ],
      { folderId: 'shot-work', order: 3, cover: { gradient: 'lagoon' }, tags: ['meetings'], updatedAt: now - 22 * hour },
    ),
    note('shot-interview', 'Interview questions', [line('bulletListItem', 'What do you write down every day?')], {
      folderId: 'shot-work',
      order: 2,
      cover: { gradient: 'midnight' },
      updatedAt: now - 30 * hour,
    }),
    note(
      'shot-trip',
      'Trip to Lofoten',
      [
        line('paragraph', 'Late June, when the sun never sets. Fly to Bodø, then the ferry to Moskenes.'),
        line('checkListItem', 'Book the cabin', { checked: true }),
        line('checkListItem', 'Rain gear'),
      ],
      { folderId: 'shot-travel', favorite: true, cover: { assetId: 'shot-lofoten' }, tags: ['travel'], updatedAt: now - 5 * hour },
    ),
    note(
      'shot-pasta',
      'Pasta al limone',
      [line('paragraph', 'Serves 2. Fifteen minutes, start to finish.'), line('heading', 'Ingredients', { level: 3 }), line('bulletListItem', '200 g spaghetti')],
      { folderId: 'shot-home', favorite: true, cover: { illustration: 'shopping' }, tags: ['home'], updatedAt: now - 8 * hour },
    ),
    note(
      'shot-books',
      'Books to read',
      [
        line('bulletListItem', 'The Design of Everyday Things, Don Norman'),
        line('bulletListItem', 'Four Thousand Weeks, Oliver Burkeman'),
        line('bulletListItem', 'The Overstory, Richard Powers'),
        line('bulletListItem', 'Piranesi, Susanna Clarke'),
      ],
      { folderId: 'shot-reading', favorite: true, cover: { gradient: 'lavender' }, tags: ['reading'], updatedAt: now - 12 * hour },
    ),
    note(
      'shot-overview',
      'Scratchpad',
      [
        line('heading', 'This week', { level: 3 }),
        line('checkListItem', 'Launch plan review on Thursday', { checked: true }),
        line('checkListItem', 'Book the ferry'),
        line('checkListItem', 'Call mum on Sunday'),
      ],
      { overview: true, updatedAt: now - 2 * hour },
    ),
  ])
  await db.boards.add({
    id: 'shot-board',
    title: 'Launch board',
    folderId: 'shot-work',
    createdAt: now - 96 * hour,
    updatedAt: now - hour,
    viewport: { x: 41, y: 105, zoom: 0.8 },
    nodes: [
      { id: 'week', type: 'frame', title: 'This week', x: 0, y: 0, width: 618, height: 416 },
      { id: 'next', type: 'frame', title: 'Next', x: 680, y: 0, width: 338, height: 416 },
      { id: 'plan', type: 'note', noteId: 'shot-plan', x: 29, y: 60, width: 258, height: 333 },
      { id: 'sync', type: 'note', noteId: 'shot-sync', x: 330, y: 60, width: 258, height: 333 },
      { id: 'interview', type: 'note', noteId: 'shot-interview', view: 'cover', x: 720, y: 60, width: 258, height: 188 },
      { id: 'ask', type: 'text', text: 'Ask Sam about the copy deck before Friday', size: 's', x: 728, y: 296, width: 240, height: 60 },
      { id: 'beta', type: 'text', text: 'Beta starts Monday', size: 'l', x: 39, y: 495, width: 420, height: 70 },
      { id: 'reine', type: 'image', assetId: 'shot-sunset', alt: 'Offsite in Reine', style: 'polaroid', x: 535, y: 455, width: 248, height: 229 },
    ],
    edges: [
      { id: 'plan-sync', source: 'plan', target: 'sync', label: 'then' },
      { id: 'sync-interview', source: 'sync', target: 'interview' },
    ],
  })

  localStorage.clear()
  localStorage.setItem('theme', mode)
  // An own theme that is the ready-made one but for the Gradient
  const look = changeLook(addTheme(withTheme(DEFAULT_APPEARANCE, theme)), { gradient: false })
  localStorage.setItem('localnotes:appearance', JSON.stringify({ ...look, motion: 'reduce' }))
  localStorage.setItem('localnotes:firstSteps', JSON.stringify({ done: [], hidden: true }))
  localStorage.setItem('localnotes:expanded', JSON.stringify(['shot-work', 'shot-launch']))
  localStorage.setItem('localnotes:collapsedSections', JSON.stringify({ recent: true }))
  localStorage.setItem('localnotes:lastExport', String(now - 50 * hour))
  localStorage.setItem('localnotes:toastHintSeen', '1')
}

/** For the picture of Settings: Friendly in sage, and two own themes to choose from */
async function seedOwnThemes() {
  const { addTheme, changeLook, DEFAULT_APPEARANCE, withTheme } = await import('/src/lib/appearance.ts')
  let look = addTheme(withTheme(DEFAULT_APPEARANCE, 'quiet'), undefined, 'Terminal')
  look = changeLook(look, { tint: 'sky', uiFont: 'geist-mono', colorOn: 'accent', texture: 'dots' })
  look = addTheme(withTheme(look, 'friendly'), undefined, 'Sunday')
  look = changeLook(look, { tint: 'orange', uiFont: 'source-serif', corners: 'round', texture: 'laid' })
  look = changeLook(withTheme(look, 'friendly'), { tint: 'sage' })
  localStorage.setItem('localnotes:appearance', JSON.stringify({ ...look, motion: 'reduce' }))
}

/** For the picture of the welcome screen: Lodoc as it opens the first time */
async function seedNothing(mode) {
  const { db } = await import('/src/db/db.ts')
  await Promise.all(db.tables.map((table) => table.clear()))
  localStorage.clear()
  localStorage.setItem('theme', mode)
}

/** For the picture of what was shared from other apps: three things in the Collected note. Gives its id */
async function seedCollected() {
  const { collectShared } = await import('/src/lib/collect.ts')
  const { db } = await import('/src/db/db.ts')
  const share = (shared) => collectShared({ title: '', text: '', url: '', ...shared })
  await share({ text: 'Remember to try the dot grid texture' })
  await share({ title: "What's new in Lodoc", url: 'https://lodoc.app/changelog/' })
  const { noteId } = await share({ text: 'Pick up the parcel before 6' })
  await db.notes.update(noteId, { cover: { gradient: 'lagoon' } })
  localStorage.setItem('localnotes:toastHintSeen', '1')
  localStorage.setItem('localnotes:firstSteps', JSON.stringify({ done: [], hidden: true }))
  return noteId
}

/** A page of the app's origin that isn't the app; tried again if the dev server was busy (it restarts, or rebuilds the website) */
async function openEmpty(url) {
  for (let attempt = 0; attempt < 5; attempt++) {
    await send('Page.navigate', { url })
    for (let i = 0; i < 40; i++) {
      if (await evaluate(`location.href === ${JSON.stringify(url)} && document.readyState === 'complete'`).catch(() => false)) return
      await wait(100)
    }
  }
  throw new Error(`${url} doesn't open: is the app running?`)
}

/** Until the view is there with its fonts and pictures (not those further down, which load once they are scrolled to), and a moment more for what settles after them */
async function shown(selector) {
  for (let i = 0; i < 100; i++) {
    const ready = await evaluate(`!!document.querySelector(${JSON.stringify(selector)}) && document.fonts.status === 'loaded' && [...document.images].every((i) => i.complete || (i.loading === 'lazy' && (i.getBoundingClientRect().top > innerHeight || i.getBoundingClientRect().left > innerWidth)))`)
    if (ready) return wait(900)
    await wait(100)
  }
  throw new Error(`Nothing at ${selector} after 10 seconds`)
}

/** Clicks into the empty line of the note and types "/", so the block menu opens there */
async function openSlashMenu() {
  const box = await evaluate(`(() => {
    const empty = [...document.querySelectorAll('.bn-block-content[data-content-type="paragraph"]')].find((el) => !el.textContent.trim())
    // Scrolled so the empty line sits low on the screen, with room for the menu under it
    let scroller = empty.parentElement
    while (scroller && !(scroller.scrollHeight > scroller.clientHeight && getComputedStyle(scroller).overflowY !== 'visible')) scroller = scroller.parentElement
    ;(scroller ?? document.scrollingElement).scrollTop += empty.getBoundingClientRect().top - 370
    const r = empty.getBoundingClientRect()
    return { x: r.left + 10, y: r.top + r.height / 2 }
  })()`)
  for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x: box.x, y: box.y, button: 'left', clickCount: 1 })
  await wait(200)
  await send('Input.insertText', { text: '/' })
  await wait(600)
}

/** The block menu, scrolled past the headings to where the kinds of blocks differ most, close up with only the "/" above it */
async function blocksCloseUp() {
  await evaluate(`(() => {
    document.activeElement.style.caretColor = 'transparent'
    // The rest of the note out of the picture (the "/" is in its only paragraph). A stylesheet, as the editor takes back styles on its lines
    document.head.append(Object.assign(document.createElement('style'), { textContent: '.bn-block-content:not([data-content-type="paragraph"]) { visibility: hidden !important }' }))
    const menu = document.querySelector('.bn-suggestion-menu')
    const label = [...menu.querySelectorAll('*')].find((el) => !el.children.length && el.textContent.trim() === 'Basic blocks')
    menu.scrollTop += label.getBoundingClientRect().top - menu.getBoundingClientRect().top - 4
  })()`)
  await wait(200)
  const box = await boxOf('.bn-suggestion-menu')
  // In the shape of the board's picture (site.css, .shot-main); what doesn't fit is cut off below
  const width = box.width + 2 * 72
  return { clip: { x: box.x - 72, y: box.y - 72, width, height: (width * 800) / 1024, scale: 1.25 } }
}

/** Ctrl+K with a word typed: only its window with its shadow, on nothing, to stand on the page's own surface */
const searchFor = (query) => async () => {
  for (const type of ['keyDown', 'keyUp']) await send('Input.dispatchKeyEvent', { type, key: 'k', code: 'KeyK', windowsVirtualKeyCode: 75, modifiers: 2 })
  await wait(500)
  await send('Input.insertText', { text: query })
  await wait(500)
  await evaluate(`document.head.append(Object.assign(document.createElement('style'), { textContent: 'html, body { background: none !important } html::before, body::before, #root, [data-slot="dialog-overlay"] { visibility: hidden !important; opacity: 0 !important }' }))`)
  await send('Emulation.setDefaultBackgroundColorOverride', { color: { r: 0, g: 0, b: 0, a: 0 } })
  await wait(300)
  const box = await boxOf('[data-slot="dialog-content"]')
  return { clip: { x: box.x - 24, y: box.y - 24, width: box.width + 48, height: box.height + 48, scale: 1 } }
}

const boxOf = (selector) => evaluate(`(() => { const { x, y, width, height } = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect(); return { x, y, width, height } })()`)

try {
  await send('Page.enable')
  const desktop = () => send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 2, mobile: false })
  await desktop()
  // The Overview greets by the time of day: a time zone where it is ten in the morning now ("Etc/GMT-3" is three hours ahead)
  const ahead = ((10 - new Date().getUTCHours() + 36) % 24) - 12
  await send('Emulation.setTimezoneOverride', { timezoneId: `Etc/GMT${ahead > 0 ? '-' : '+'}${Math.abs(ahead)}` })
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] })
  const save = async (file, params) => {
    const { data } = await send('Page.captureScreenshot', params)
    const out = join(SITE, file)
    mkdirSync(dirname(out), { recursive: true })
    writeFileSync(out, Buffer.from(data, 'base64'))
    console.log('saved', out)
  }
  for (const theme of THEMES)
    for (const mode of ['light', 'dark']) {
      // Filled from a page of the same origin that isn't the app, so no open app writes its own state in between
      const empty = new URL('favicon-32x32.png', APP).href
      await openEmpty(empty)
      await evaluate(`(${seed})(${JSON.stringify(mode)}, ${JSON.stringify(theme)})`)
      for (const shot of SHOTS) {
        if (ONLY ? !ONLY.includes(shot.about) : !shot.about && theme !== 'friendly') continue
        // Through a blank page, so each view loads afresh instead of only changing the hash
        await send('Page.navigate', { url: 'about:blank' })
        await wait(200)
        await send('Page.navigate', { url: new URL(shot.hash, APP).href })
        await shown(shot.ready)
        await shot.prepare?.()
        if (shot.file && theme === 'friendly' && !ONLY) await save(`${shot.file}-${mode}.png`, { format: 'png' })
        if (shot.about) await save(`about/${shot.about}-${theme}-${mode}.webp`, { format: 'webp', quality: 82, ...(await shot.closeUp?.()) })
        await send('Emulation.setDefaultBackgroundColorOverride')
      }
      if (theme === 'friendly' && !ONLY) {
        await openEmpty(empty)
        await evaluate(`(${seedOwnThemes})()`)
        await send('Page.navigate', { url: new URL('#/settings/appearance', APP).href })
        await shown('[data-setting="ownThemes"]')
        await save(`docs/img/appearance-${mode}.jpg`, { format: 'jpeg', quality: 88, clip: { x: 0, y: 0, width: 1280, height: 800, scale: 0.5 } })

        await openEmpty(empty)
        await evaluate(`(${seedNothing})(${JSON.stringify(mode)})`)
        await send('Page.navigate', { url: APP })
        await shown('main h1')
        await save(`docs/img/welcome-${mode}.png`, { format: 'png' })

        await openEmpty(empty)
        const collected = await evaluate(`(${seedCollected})()`)
        await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true })
        await send('Emulation.setTouchEmulationEnabled', { enabled: true })
        await send('Page.navigate', { url: new URL(`#/note/${collected}`, APP).href })
        await shown('.bn-block-content')
        await save(`docs/img/collected-${mode}.png`, { format: 'png' })
        await send('Emulation.setTouchEmulationEnabled', { enabled: false })
        await desktop()
      }
    }
} finally {
  ws.close()
  chrome.kill()
  await wait(300)
  rmSync(profile, { recursive: true, force: true, maxRetries: 3 })
}
