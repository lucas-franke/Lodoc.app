import { hasTitlePlaceholder, parseDay } from './placeholders'

// How an Obsidian vault works, for the Markdown import (lib/import-markdown.ts): there a note's name is its file name
// (a first heading is only text), [[links]] go by file name or path, one folder holds the templates, and another the
// daily notes. Where those are is read from the vault's own settings in .obsidian. Pure functions.

const NOTION_ID = /\s+[0-9a-f]{32}$/i

export const segments = (path: string) => path.split('/').filter(Boolean)
export const stripExt = (name: string) => name.replace(/\.[^./]+$/, '')
/** A folder's name as it is shown; its dots are part of it ("v1.2"), unlike a file's */
export const folderName = (name: string) => name.replace(NOTION_ID, '').trim().normalize('NFC') || 'Untitled'
export const cleanName = (name: string) => folderName(stripExt(name))

/** "a/b/../c.png" → "a/c.png" */
export function normalizePath(path: string) {
  const out: string[] = []
  for (const s of segments(path)) {
    if (s === '..') out.pop()
    else if (s !== '.') out.push(s)
  }
  return out.join('/')
}

/** Names are compared without case; Macs write "ü" in file names as two characters */
const fold = (text: string) => text.normalize('NFC').toLowerCase().trim()

// ---- the vault's settings

export interface VaultSettings {
  /** Folders whose notes are templates, as paths in the import */
  templateFolders: string[]
  /** What {{date}} and {{time}} without a format stand for, if it was changed */
  dateFormat?: string
  timeFormat?: string
  /** Where the daily notes are and how they are named; `template` is the path of theirs, without .md */
  daily?: { folder: string; format: string; template?: string }
}

/** The settings files that matter (any of them tells that this is a vault), within its .obsidian */
const SETTINGS_FILE = /(^|\/)\.obsidian\/([^/]+\.json|plugins\/templater-obsidian\/data\.json)$/
export const isVaultSetting = (path: string) => SETTINGS_FILE.test(path)

/** Reads a vault's settings from its .obsidian files (path → text); null when none came along */
export function readVaultSettings(files: Map<string, string>): VaultSettings | null {
  // With a vault inside a vault, the outer one counts
  const paths = [...files.keys()].filter(isVaultSetting).sort((a, b) => a.indexOf('.obsidian/') - b.indexOf('.obsidian/'))
  if (!paths.length) return null
  const base = paths[0].slice(0, paths[0].indexOf('.obsidian/'))
  const read = (name: string): Record<string, unknown> | null => {
    try {
      const json: unknown = JSON.parse(files.get(`${base}.obsidian/${name}`) ?? 'null')
      return json && typeof json === 'object' ? (json as Record<string, unknown>) : null
    } catch {
      return null
    }
  }
  const text = (value: unknown) => (typeof value === 'string' && value.trim() ? value.trim() : undefined)
  const templates = read('templates.json')
  const templater = read('plugins/templater-obsidian/data.json')
  const daily = read('daily-notes.json')
  const inVault = (path: string) => normalizePath(base + path)
  const folders = [text(templates?.folder), text(templater?.templates_folder)].filter((f) => f !== undefined)
  return {
    // "/" means the whole vault, which says nothing about which notes are templates
    templateFolders: folders.map(inVault).filter((f) => f !== normalizePath(base)),
    dateFormat: text(templates?.dateFormat),
    timeFormat: text(templates?.timeFormat),
    ...(daily
      ? {
          daily: {
            folder: inVault(text(daily.folder) ?? ''),
            format: text(daily.format) ?? 'YYYY-MM-DD',
            template: text(daily.template) && inVault(text(daily.template)!.replace(/\.md$/i, '')),
          },
        }
      : {}),
  }
}

export const samePath = (a: string, b: string) => fold(a) === fold(b)
const inFolder = (path: string, folder: string) => !folder || fold(path).startsWith(fold(folder) + '/')

/** "Templates", "91 Vorlagen", "_templates": for a vault whose settings didn't come along */
const TEMPLATE_FOLDER = /^[\d\s._-]*(templates?|vorlagen?|mod[eè]les?|plantillas?|modelli|sjablonen)$/i

export function isTemplateFile(path: string, heading: string | null, settings: VaultSettings | null) {
  if (settings?.templateFolders.length) return settings.templateFolders.some((folder) => inFolder(path, folder))
  return segments(path).slice(0, -1).some((s) => TEMPLATE_FOLDER.test(s.normalize('NFC'))) || (!!heading && hasTitlePlaceholder(heading))
}

/** The day a daily note is for, from its name ("2026-10-20"), or null for any other note */
export function dailyNoteDay(path: string, settings: VaultSettings | null, locale?: string) {
  const daily = settings?.daily
  if (!daily || !inFolder(path, daily.folder)) return null
  return parseDay(stripExt(path.slice(daily.folder ? daily.folder.length + 1 : 0)), daily.format, locale)
}

/** {{date}} and {{time}} with the vault's own formats written in, so they mean the same here */
export function spellOutFormats(text: string, { dateFormat, timeFormat }: VaultSettings) {
  return text
    .replace(/\{\{\s*date\s*\}\}/gi, (m) => (dateFormat ? `{{date:${dateFormat}}}` : m))
    .replace(/\{\{\s*time\s*\}\}/gi, (m) => (timeFormat ? `{{time:${timeFormat}}}` : m))
}

// ---- names

const firstHeading = /^\s*#[ \t]+(.+?)[ \t]*#*[ \t]*(\r?\n|$)/

/** The text's first line if it is a "# Heading" */
export const headingOf = (text: string) => firstHeading.exec(text)?.[1].trim() ?? null

/** Letters and digits only: what is left of a title once it had to become a file name */
const bare = (text: string) => fold(text).replace(/[^\p{L}\p{N}]+/gu, '')

/** Whether a file name is this title, give or take what a file name can't hold (and the length it is cut to) */
function isNameOf(fileName: string, title: string) {
  const name = bare(fileName)
  const full = bare(title)
  if (!name || !full) return fold(fileName) === fold(title)
  return name === full || (name.length >= 40 && full.startsWith(name))
}

/**
 * A note's title and text. In a vault the file name is the title, and a first heading that says something else stays
 * in the text. Elsewhere (a Notion export, a download from Lodoc, plain files) a first "# Heading" is the title.
 */
export function titleAndBody(text: string, fileName: string, vault: boolean) {
  const match = firstHeading.exec(text)
  const name = cleanName(fileName)
  if (!match) return { title: name, body: text }
  const heading = match[1].trim()
  const isTitle = !vault || NOTION_ID.test(stripExt(fileName)) || (!hasTitlePlaceholder(heading) && isNameOf(name, heading))
  return isTitle ? { title: heading, body: text.slice(match[0].length) } : { title: name, body: text }
}

const WIKI_LINK = /\[\[([^\][|#]+)(?:#[^\][|]*)?(?:\|([^\][]*))?\]\]/g

/**
 * Whether the files work like a vault even though its settings didn't come along: they link to each other by file
 * name. A folder downloaded from Lodoc does too, but there every file starts with its title.
 */
export function looksLikeVault(files: { path: string; text: string }[]) {
  const startsWithTitle = ({ path, text }: { path: string; text: string }) => {
    const heading = headingOf(text)
    return !!heading && isNameOf(cleanName(segments(path).pop()!).replace(/ \(\d+\)$/, ''), heading)
  }
  if (files.every(startsWithTitle)) return false
  const names = new Set(files.map((f) => fold(cleanName(segments(f.path).pop()!))))
  return files.some(({ text }) => {
    const heading = headingOf(text)
    if (heading && hasTitlePlaceholder(heading)) return true
    const prose = text.replace(/```[\s\S]*?(```|$)|`[^`\n]*`/g, '')
    return [...prose.matchAll(WIKI_LINK)].some((m) => names.has(linkName(m[1])))
  })
}

// ---- links

const linkName = (target: string) => fold(segments(target.replace(/\\$/, '')).pop() ?? '').replace(/\.md$/, '')

/** ![[photo.png]] is an image; any other embed (a note, a PDF) becomes a plain link, as notes can't be shown inside others */
export function embedsToMarkdown(text: string) {
  return text.replace(/!\[\[([^\]|]+?)(\|[^\]]*)?\]\]/g, (_, target: string, rest = '') =>
    /\.(png|jpe?g|gif|webp|avif|bmp|svg)$/i.test(target.trim()) ? `![](${encodeURI(target.trim())})` : `[[${target}${rest}]]`,
  )
}

export interface LinkTarget {
  id: string
  path: string
  title: string
  /** Its first heading, when that isn't the title */
  heading?: string | null
}

/**
 * Finds the note a link means: by path if it has one, by file name (the one in the same folder first, then the one
 * closest to the top, as Obsidian does), then by title or heading.
 */
export function linkFinder<T extends LinkTarget>(notes: T[]) {
  const byPath = new Map(notes.map((n) => [fold(stripExt(n.path)), n]))
  const byName = new Map<string, T[]>()
  const byTitle = new Map<string, T>()
  const add = (name: string, note: T) => {
    const list = byName.get(name)
    if (!list) byName.set(name, [note])
    else if (!list.includes(note)) list.push(note)
  }
  for (const n of notes) {
    const file = segments(n.path).pop()!
    add(fold(stripExt(file)), n)
    add(fold(cleanName(file)), n)
    for (const title of [n.title, n.heading]) {
      if (title && !hasTitlePlaceholder(title) && !byTitle.has(fold(title))) byTitle.set(fold(title), n)
    }
  }
  const folderOf = (path: string) => fold(segments(path).slice(0, -1).join('/'))
  const path = (target: string, from: string) => byPath.get(fold(normalizePath(`${folderOf(from)}/${target}`)))

  return {
    /** [text](../Other%20note.md): a path from the file it is in */
    byPath: (target: string, from: string) => path(stripExt(target), from),
    /** [[Other note]], [[Folder/Other note]] */
    byName(target: string, from: string): T | undefined {
      const clean = target.replace(/\\$/, '').replace(/\.md$/i, '').trim()
      if (clean.includes('/')) {
        const whole = fold(normalizePath(clean))
        const found = path(clean, from) ?? byPath.get(whole) ?? notes.find((n) => fold(stripExt(n.path)).endsWith('/' + whole))
        if (found) return found
      }
      const named = byName.get(linkName(clean)) ?? []
      const near = named.find((n) => folderOf(n.path) === folderOf(from))
      return near ?? [...named].sort((a, b) => segments(a.path).length - segments(b.path).length)[0] ?? byTitle.get(fold(clean))
    },
  }
}

type Inline = { type: string; text?: string; props?: Record<string, unknown>; styles?: Record<string, unknown> }

/** A piece of text with the [[links]] that `find` knows as note links; what it doesn't know stays as written */
export function linkWikiText<T extends Inline>(item: T, find: (target: string) => { id: string; title: string } | undefined): (T | Inline)[] {
  if (item.type !== 'text' || !item.text?.includes('[[') || item.styles?.code) return [item]
  const text = item.text
  const out: (T | Inline)[] = []
  let last = 0
  for (const m of text.matchAll(WIKI_LINK)) {
    const note = find(m[1].trim())
    if (!note) continue
    if (m.index > last) out.push({ ...item, text: text.slice(last, m.index) })
    const alias = m[2]?.trim() ?? ''
    out.push({ type: 'noteLink', props: { noteId: note.id, title: note.title, alias: alias === note.title ? '' : alias } })
    last = m.index + m[0].length
  }
  if (!last) return [item]
  if (last < text.length) out.push({ ...item, text: text.slice(last) })
  return out
}
