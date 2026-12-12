import { CalendarDays, ClipboardList, ListChecks, Users, type LucideIcon } from 'lucide-react'
import { createNote } from '@/db/notes'
import { db } from '@/db/db'
import type { Note, StoredBlock } from '@/db/schema'
import { h, li, p, todo } from './blocks'
import { noteExcerpt, noteTitle } from './note-text'
import { contentHasTitlePlaceholder, fillContent, fillText, hasTitlePlaceholder } from './placeholders'
import { repairContent } from './repair-content'
import { linkWikiText } from './vault'
import { formatDate, formatLongDate } from './format'

// Ready-made starting points for common notes. A template only fills a new note; nothing links back to it.

const today = () => formatLongDate(new Date())
const shortDate = () => formatDate(new Date())

export const TEMPLATES: { id: string; name: string; icon: LucideIcon; title: () => string; content: () => StoredBlock[] }[] = [
  {
    id: 'meeting',
    name: 'Meeting notes',
    icon: Users,
    title: () => `Meeting – ${shortDate()}`,
    content: () => [h(2, 'Attendees'), li(), h(2, 'Agenda'), li(), h(2, 'Notes'), p(), h(2, 'Action items'), todo()],
  },
  {
    id: 'journal',
    name: 'Daily journal',
    icon: CalendarDays,
    title: today,
    content: () => [h(2, 'Grateful for'), li(), h(2, 'What would make today great'), todo(), h(2, 'Notes'), p()],
  },
  {
    id: 'project',
    name: 'Project plan',
    icon: ClipboardList,
    title: () => 'New project',
    content: () => [h(2, 'Goal'), p(), h(2, 'Milestones'), todo(), h(2, 'Open questions'), li(), h(2, 'Links'), li()],
  },
  {
    id: 'todo',
    name: 'To-do list',
    icon: ListChecks,
    title: () => 'To-do',
    content: () => [todo(), todo(), todo()],
  },
]

/** What the empty line under each template heading is for (shown as its placeholder, see template-hints.ts) */
export const HEADING_HINTS: Record<string, string> = {
  attendees: "Who's there",
  agenda: 'Topic',
  notes: 'Anything worth remembering',
  'action items': 'Who does what by when',
  'grateful for': 'Something small counts too',
  'what would make today great': 'One thing for today',
  goal: 'What does done look like?',
  milestones: 'The first step',
  'open questions': "What's still unclear?",
  links: 'Paste a link',
}

/**
 * Whether a note is offered as a template. Notes titled "{{title}}" are, unless told otherwise: templates from an
 * Obsidian vault that came in before the import knew about them.
 */
export const isTemplate = (note: Pick<Note, 'template' | 'title' | 'overview'>) =>
  !note.overview && (note.template ?? hasTitlePlaceholder(note.title))

/** What a template is called in menus; one that is only called "{{title}}" also shows how it starts */
export function templateName(note: Pick<Note, 'title' | 'content'>) {
  if (!hasTitlePlaceholder(note.title)) return noteTitle(note)
  const start = noteExcerpt(note).find((line) => line.kind !== 'image')
  return start && 'text' in start ? `${noteTitle(note)} · ${start.text}` : noteTitle(note)
}

/** Whether a new note from this template needs to be given a title first */
export const asksForTitle = (note: Pick<Note, 'title' | 'content' | 'templateAsks' | 'journalTemplate'>) =>
  !!note.templateAsks || hasTitlePlaceholder(note.title) || contentHasTitlePlaceholder(note.content)

type Inline = Parameters<typeof linkWikiText>[0]

/** A template's content for a note with this title: what it leaves open filled in, and [[links]] made into note links */
export async function filledContent(template: Pick<Note, 'content'>, title: string): Promise<StoredBlock[]> {
  const content = fillContent(repairContent(template.content), { title: title.trim() || 'Untitled' })
  // A link such as [[{{date}}]] only has a note to lead to now
  const notes = JSON.stringify(content.map(withoutUrls)).includes('[[') ? await db.notes.filter((n) => !n.overview && !isTemplate(n)).toArray() : []
  if (!notes.length) return content
  const byTitle = new Map(notes.map((n) => [noteTitle(n).toLowerCase(), { id: n.id, title: noteTitle(n) }]))
  const link = (value: unknown): unknown => {
    if (Array.isArray(value)) return value.flatMap((v) => (isText(v) ? linkWikiText(v, (target) => byTitle.get(target.toLowerCase())) : [link(v)]))
    if (!value || typeof value !== 'object' || (value as { type?: string }).type === 'codeBlock') return value
    // The text of a web link can't hold another link
    if ((value as { type?: string }).type === 'link') return value
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, link(v)]))
  }
  return link(content) as StoredBlock[]
}

const isText = (value: unknown): value is Inline => !!value && typeof value === 'object' && (value as Inline).type === 'text'
/** Images are stored in the text as long data URLs: not worth searching */
const withoutUrls = (block: StoredBlock) => ({ ...block, props: undefined })

/**
 * A new note from one of your own templates (see isTemplate), in the given folder: a copy with {{title}}, {{date}}
 * and the like filled in. `title` is what the new note is called, if it was asked for (asksForTitle); without
 * one it takes the template's title. Returns its id.
 */
export async function createFromNote(templateId: string, folderId: string | null = null, title?: string) {
  const template = await db.notes.get(templateId)
  const id = await createNote(folderId)
  if (!template) return id
  const named = title?.trim()
  // "Meeting {{title}}" keeps its wording; the name of an imported template is only the template's
  const newTitle =
    named === undefined || (hasTitlePlaceholder(template.title) && !template.templateAsks)
      ? fillText(template.title, { title: named ?? '' }).trim()
      : named
  await db.notes.update(id, {
    title: newTitle,
    content: await filledContent(template, newTitle),
    tags: [...template.tags],
    // A chosen cover comes along; the generated one stays the new note's own
    ...(template.cover !== undefined ? { cover: template.cover } : {}),
    updatedAt: Date.now(),
  })
  return id
}

/** A new note filled from a template, in the given folder. Returns its id. */
export async function createFromTemplate(templateId: string, folderId: string | null = null) {
  const template = TEMPLATES.find((t) => t.id === templateId) ?? TEMPLATES[0]
  const id = await createNote(folderId)
  await db.notes.update(id, { title: template.title(), content: template.content(), updatedAt: Date.now() })
  return id
}
