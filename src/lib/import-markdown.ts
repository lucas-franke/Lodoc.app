import { BlockNoteEditor } from '@blocknote/core'
import { unzipSync } from 'fflate'
import { quoteToCallout } from './callout'
import { editorSchema } from '@/components/editor/schema'
import { logChange } from '@/db/activity'
import { db } from '@/db/db'
import { createFolder } from '@/db/folders'
import { createNote, normalizeTag } from '@/db/notes'
import type { StoredBlock } from '@/db/schema'
import { blobToDataUrl, compressImage, NOTE_IMAGE } from './image-compress'
import { hasTitlePlaceholder } from './placeholders'
import {
  cleanName,
  dailyNoteDay,
  embedsToMarkdown,
  folderName,
  headingOf,
  isTemplateFile,
  isVaultSetting,
  linkFinder,
  linkWikiText,
  looksLikeVault,
  normalizePath,
  readVaultSettings,
  samePath,
  segments,
  spellOutFormats,
  stripExt,
  titleAndBody,
} from './vault'

// Moving in from another app: Markdown files, a folder of them (an Obsidian vault) or a zip (a Notion export)
// become notes, their folders become folders. Loaded only when an import starts (import('./import-markdown')),
// so BlockNote's parser and the zip library stay out of the main bundle.
//
// Per file: YAML front matter is dropped (its tags are kept), a first "# Heading" becomes the title (else the
// file name; in an Obsidian vault always the file name, see vault.ts), quotes starting with "[!TIP]" and the like
// become callouts, images that came along are put into the note, and [[Wiki links]] or links to other imported .md
// files become note links. Notion's ids at the end of names ("Page 1a2b…") are left out.
//
// A vault keeps working as it did: the notes in its template folder become templates (templates.ts fills in their
// {{title}} and {{date}}), its daily notes are found by "Today's journal", and new days start from its template.

type Source = { path: string; blob: Blob; modified?: number }
type Converter = BlockNoteEditor<typeof editorSchema.blockSchema, typeof editorSchema.inlineContentSchema, typeof editorSchema.styleSchema>
type Inline = { type: string; text?: string; href?: string; content?: Inline[]; styles?: Record<string, unknown>; props?: Record<string, unknown> }
type Block = { type: string; props?: Record<string, unknown>; content?: unknown; children?: Block[] }

const MARKDOWN = /\.(md|markdown|mdown|txt)$/i
const IMAGE = /\.(png|jpe?g|gif|webp|avif|bmp|svg)$/i

export type ImportResult = { notes: number; folders: number; rootFolderId: string | null; firstNoteId: string | null }

const hidden = (path: string) => segments(path).some((s) => s.startsWith('.') || s === '__MACOSX')

/** The files picked or dropped, with zips (and zips inside them, as Notion makes) unpacked */
async function collect(files: File[]): Promise<{ sources: Source[]; settings: Map<string, string>; zipName: string | null }> {
  const sources: Source[] = []
  let zipName: string | null = null
  const unzip = (bytes: Uint8Array, prefix: string) => {
    for (const [path, data] of Object.entries(unzipSync(bytes))) {
      if (path.endsWith('/')) continue
      if (/\.zip$/i.test(path)) unzip(data, prefix + path.replace(/\.zip$/i, '') + '/')
      else sources.push({ path: prefix + path, blob: new Blob([data as BlobPart]) })
    }
  }
  for (const file of files) {
    const path = file.webkitRelativePath || file.name
    if (/\.zip$/i.test(file.name)) {
      zipName ??= cleanName(file.name)
      unzip(new Uint8Array(await file.arrayBuffer()), files.length > 1 ? file.name.replace(/\.zip$/i, '') + '/' : '')
    } else sources.push({ path, blob: file, modified: file.lastModified })
  }
  // Hidden files are left out, except for what a vault's settings say about its templates and daily notes
  const settings = new Map<string, string>()
  for (const s of sources) if (isVaultSetting(s.path)) settings.set(s.path, await s.blob.text().catch(() => ''))
  return { settings, sources: sources.filter((s) => !hidden(s.path) && (MARKDOWN.test(s.path) || IMAGE.test(s.path))), zipName }
}

/** Front matter's tags ("tags: [a, b]", "tags: a, b" or a "- a" list); the rest of it is not kept */
function frontMatter(text: string): { body: string; tags: string[] } {
  const match = /^---\r?\n([\s\S]*?)\r?\n---[ \t]*(\r?\n|$)/.exec(text)
  if (!match) return { body: text, tags: [] }
  const yaml = match[1]
  const tags: string[] = []
  const inline = /^tags:[ \t]*\[?([^\]\n]*)\]?[ \t]*$/m.exec(yaml)
  if (inline?.[1].trim()) tags.push(...inline[1].split(','))
  else {
    const list = /^tags:[ \t]*\r?\n((?:[ \t]*-[^\n]*\r?\n?)+)/m.exec(yaml)
    if (list) tags.push(...list[1].split('\n').map((l) => l.replace(/^\s*-\s*/, '')))
  }
  return {
    body: text.slice(match[0].length),
    tags: tags.map((t) => normalizeTag(t.replace(/^['"]|['"]$/g, ''))).filter(Boolean),
  }
}

function walkBlocks(blocks: Block[], visit: (block: Block) => void) {
  for (const block of blocks) {
    visit(block)
    if (block.children?.length) walkBlocks(block.children, visit)
  }
}

/** Every inline array in the blocks (table cells included), so links can be rewritten in place */
function inlineArrays(blocks: Block[]): Inline[][] {
  const arrays: Inline[][] = []
  walkBlocks(blocks, (block) => {
    if (block.type === 'codeBlock') return // code holds only text
    if (Array.isArray(block.content)) arrays.push(block.content as Inline[])
    const rows = (block.content as { rows?: { cells: unknown[] }[] } | undefined)?.rows
    rows?.forEach((row) =>
      row.cells.forEach((cell) => {
        const content = Array.isArray(cell) ? cell : (cell as { content?: unknown }).content
        if (Array.isArray(content)) arrays.push(content as Inline[])
      }),
    )
  })
  return arrays
}

export async function importMarkdown(files: File[], onProgress?: (done: number, total: number) => void): Promise<ImportResult> {
  const { sources, settings: settingFiles, zipName } = await collect(files)
  const notesToMake = sources.filter((s) => MARKDOWN.test(s.path))
  if (!notesToMake.length) throw new Error('No Markdown files (.md) were found in what you picked.')
  const byPath = new Map(sources.map((s) => [s.path.toLowerCase(), s]))
  const byName = new Map(sources.map((s) => [segments(s.path).pop()!.toLowerCase(), s]))

  // A single folder around everything (a vault, a zip's top folder) becomes the one folder the import lands in;
  // a zip without one gets a folder named after it. Loose files go to Unfiled.
  const firsts = new Set(sources.map((s) => (segments(s.path).length > 1 ? segments(s.path)[0] : '')))
  const commonRoot = firsts.size === 1 && !firsts.has('') ? [...firsts][0] : null
  const rootName = commonRoot ? folderName(commonRoot) : zipName

  const texts = new Map<Source, { body: string; tags: string[] }>()
  for (const s of notesToMake) texts.set(s, frontMatter((await s.blob.text()).replace(/^\uFEFF/, '').replace(/\r\n/g, '\n')))
  const settings = readVaultSettings(settingFiles)
  const vault = !!settings || looksLikeVault(notesToMake.map((s) => ({ path: s.path, text: texts.get(s)!.body })))
  // A day that already has its journal note keeps that one, and so does a journal that is already in use
  const journals = await db.notes.filter((n) => !!n.journal || n.journalTemplate !== undefined).toArray()
  const days = new Set(journals.map((n) => n.journal))
  const dailyTemplate = notesToMake.find((s) => settings?.daily?.template && samePath(stripExt(s.path), settings.daily.template))

  let folders = 0
  const folderIds = new Map<string, string | null>()
  const ensureFolder = async (dirs: string[]): Promise<string | null> => {
    const key = dirs.join('/')
    if (folderIds.has(key)) return folderIds.get(key)!
    const parent = dirs.length > 1 ? await ensureFolder(dirs.slice(0, -1)) : rootFolderId
    const id = await createFolder(folderName(dirs[dirs.length - 1]), parent)
    folders++
    folderIds.set(key, id)
    return id
  }
  const rootFolderId = rootName ? await createFolder(rootName) : null
  if (rootFolderId) folders++

  const converter: Converter = BlockNoteEditor.create({ schema: editorSchema })
  const made: { id: string; path: string; title: string; heading: string | null; blocks: Block[] }[] = []
  const imageCache = new Map<Source, Promise<string>>()

  for (const [i, source] of notesToMake.entries()) {
    onProgress?.(i, notesToMake.length)
    const parts = segments(source.path)
    const fileName = parts.pop()!
    const dirs = commonRoot ? parts.slice(1) : parts
    const folderId = dirs.length ? await ensureFolder(dirs) : rootFolderId
    const { body: text, tags } = texts.get(source)!
    const heading = headingOf(text)
    const template = vault && (source === dailyTemplate || isTemplateFile(source.path, heading, settings))
    const { title, body } = titleAndBody(template && settings ? spellOutFormats(text, settings) : text, fileName, vault)
    const markdown = embedsToMarkdown(body)
    const blocks = converter.tryParseMarkdownToBlocks(markdown) as unknown as Block[]
    walkBlocks(blocks, quoteToCallout)

    // Images that came along go into the note (compressed, like images added in the editor)
    const pending: Promise<void>[] = []
    walkBlocks(blocks, (block) => {
      const url = block.props?.url
      if (block.type !== 'image' || typeof url !== 'string' || /^(https?|data|blob):/i.test(url)) return
      let path: string
      try {
        path = decodeURIComponent(url.split(/[?#]/)[0])
      } catch {
        path = url
      }
      const here = segments(source.path).slice(0, -1).join('/')
      const found = byPath.get(normalizePath(`${here}/${path}`).toLowerCase()) ?? byName.get(segments(path).pop()?.toLowerCase() ?? '')
      if (!found) return
      if (!imageCache.has(found)) imageCache.set(found, compressImage(found.blob, NOTE_IMAGE).then(blobToDataUrl))
      pending.push(
        imageCache.get(found)!.then(
          (dataUrl) => void (block.props = { ...block.props, url: dataUrl, name: block.props?.name || segments(path).pop() }),
          () => undefined,
        ),
      )
    })
    await Promise.all(pending)

    const id = await createNote(folderId)
    const time = source.modified ?? Date.now()
    const day = template ? null : dailyNoteDay(source.path, settings)
    await db.notes.update(id, {
      title,
      tags: [...new Set(tags)],
      createdAt: time,
      updatedAt: time,
      // The title of a vault's template is only its name, so new notes ask for theirs
      ...(template ? { template: true, templateAsks: !hasTitlePlaceholder(title) || undefined } : {}),
      ...(source === dailyTemplate && !journals.length ? { journalTemplate: settings!.daily!.format } : {}),
      ...(day && !days.has(day) ? { journal: day } : {}),
    })
    if (day) days.add(day)
    made.push({ id, path: source.path, title, heading, blocks })
  }

  // Links between the imported notes: [[Title]] / [[Folder/Title|alias]] and [text](Other%20note.md)
  const find = linkFinder(made)
  const noteLink = (n: { id: string; title: string }, content: Inline[] = []): Inline => {
    const text = content.map((c) => c.text ?? '').join('').trim()
    return { type: 'noteLink', props: { noteId: n.id, title: n.title, alias: text === n.title ? '' : text } }
  }

  for (const n of made) {
    for (const content of inlineArrays(n.blocks)) {
      const next: Inline[] = []
      for (const item of content) {
        if (item.type === 'link' && item.href && /\.md(#.*)?$/i.test(item.href) && !/^[a-z]+:/i.test(item.href)) {
          let target = item.href.replace(/#.*$/, '')
          try {
            target = decodeURIComponent(target)
          } catch {
            // keep it as written
          }
          const linked = find.byPath(target, n.path)
          next.push(linked ? noteLink(linked, item.content) : item)
        } else next.push(...linkWikiText(item, (target) => find.byName(target, n.path)))
      }
      content.splice(0, content.length, ...next)
    }
    await db.notes.update(n.id, { content: n.blocks as unknown as StoredBlock[] })
  }
  onProgress?.(notesToMake.length, notesToMake.length)

  logChange(`Imported ${made.length === 1 ? '1 note' : `${made.length} notes`} from Markdown`, rootFolderId ? { type: 'folder', id: rootFolderId, title: rootName! } : undefined)
  return { notes: made.length, folders, rootFolderId, firstNoteId: made[0]?.id ?? null }
}
