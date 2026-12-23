import {
  ArchiveRestore,
  BookOpen,
  CalendarDays,
  ChevronDown,
  Contrast,
  FilePlus,
  FileText,
  FolderInput,
  Folder as FolderIcon,
  FolderPlus,
  Hash,
  Keyboard,
  LayoutGrid,
  LayoutTemplate,
  Moon,
  Settings,
  Sun,
  Trash2,
  Waves,
  History,
  type LucideIcon,
  ListChecks,
} from 'lucide-react'
import { useTheme } from 'next-themes'
import { useEffect, useRef, useState, type ComponentType, type ReactNode } from 'react'
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandShortcut,
} from '@/components/ui/command'
import { boardTitle, createBoard } from '@/db/boards'
import { useBoards, useFolders, useNotes } from '@/db/lists'
import { createFolder } from '@/db/folders'
import { createNote, noteSnippetText, noteText, noteTitle, tagCounts } from '@/db/notes'
import type { Board, Folder, Note } from '@/db/schema'
import { SECTION_META } from '@/components/settings/section-meta'
import { openBoard, openFolder, openNote, openTag, openActivity, useRoute, openSettings, SETTINGS_SECTIONS } from '@/hooks/useRoute'
import { getAppearance, updateAppearance } from '@/hooks/useAppearance'
import { emitAppEvent } from '@/lib/app-events'
import { reducedMotion } from '@/lib/joy'
import { isTouchScreen } from '@/lib/keyboard'
import { openGuideNote } from '@/lib/guide'
import { markStep, showFirstSteps } from '@/lib/first-steps'
import { openTodaysJournal } from '@/lib/journal'
import { newFromOwnTemplate } from '@/lib/template-title'
import { createFromTemplate, isTemplate, templateName, TEMPLATES } from '@/lib/templates'
import { exportProject } from '@/lib/project-file'
import { SETTINGS_INDEX } from '@/lib/settings-index'
import { excerptAround, hasAllTerms, rankNotes, searchTerms, splitMatches } from '@/lib/search'

/** How many notes a search lists before "Show all" */
const NOTES_SHOWN = 8

type Icon = LucideIcon | ComponentType<{ className?: string }>
type Action = { id: string; label: string; icon: Icon; keywords?: string; shortcut?: string; run: () => void }

/**
 * Ctrl+K: one field to find any note, folder or board (title and text) and to run the app's commands.
 * With an empty field it shows what was edited last.
 */
export function CommandPalette({
  open,
  onOpenChange,
  newNoteFolderId,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Where "New note" puts the note (the folder you are in), like Ctrl+Alt+N */
  newNoteFolderId: string | null
}) {
  const [query, setQuery] = useState('')
  // The query whose notes are all listed ("Show all 14 notes"); typing something else goes back to the first few
  const [allFor, setAllFor] = useState<string | null>(null)
  const all = { notes: useNotes(), folders: useFolders(), boards: useBoards() }
  const data = open && all.notes && all.folders && all.boards ? { notes: all.notes, folders: all.folders, boards: all.boards } : null
  const { resolvedTheme, setTheme } = useTheme()
  const onBoard = useRoute()?.type === 'board'
  // Opened by a shortcut or a button that isn't its Radix trigger, so remember where focus was and go back
  // there when the palette is dismissed (a command that ran leaves focus to whatever it opened)
  const returnFocus = useRef<HTMLElement | null>(null)
  const ran = useRef(false)
  const visibleHeight = useVisibleHeight(open)
  // A first step: finding things (lib/first-steps.ts)
  useEffect(() => {
    if (open) markStep('find')
  }, [open])
  const close = (o: boolean) => {
    onOpenChange(o)
    if (!o) {
      setQuery('')
      setAllFor(null)
    }
  }
  const run = (fn: () => void) => () => {
    ran.current = true
    close(false)
    fn()
  }

  const dark = resolvedTheme === 'dark'
  const highContrast = document.documentElement.dataset.contrast === 'high'
  const actions: Action[] = [
    { id: 'new-note', label: 'New note', icon: FilePlus, shortcut: 'Ctrl Alt N', run: async () => openNote(await createNote(newNoteFolderId)) },
    { id: 'journal', label: "Today's journal", icon: CalendarDays, keywords: 'daily diary today date', shortcut: 'Ctrl Alt J', run: async () => openNote(await openTodaysJournal()) },
    ...TEMPLATES.map((t) => ({ id: 'template-' + t.id, label: 'New ' + t.name.toLowerCase(), icon: t.icon, keywords: 'template ' + t.name, run: async () => openNote(await createFromTemplate(t.id, newNoteFolderId)) })),
    ...(data?.notes ?? []).filter(isTemplate).map((n) => ({ id: 'own-template-' + n.id, label: `New from "${templateName(n)}"`, icon: LayoutTemplate, keywords: 'template', run: () => void newFromOwnTemplate(n, newNoteFolderId) })),
    { id: 'new-folder', label: 'New folder', icon: FolderPlus, run: async () => openFolder(await createFolder('New folder', null, true)) },
    { id: 'new-board', label: 'New board', icon: LayoutGrid, keywords: 'canvas', run: async () => openBoard(await createBoard()) },
    ...(onBoard ? [{ id: 'tidy-board', label: 'Tidy up this board', icon: LayoutGrid, keywords: 'arrange grid align layout clean order', run: () => emitAppEvent('tidy-board') }] : []),
    { id: 'theme', label: dark ? 'Switch to light mode' : 'Switch to dark mode', icon: dark ? Sun : Moon, keywords: 'theme dark light', run: () => setTheme(dark ? 'light' : 'dark') },
    { id: 'settings', label: 'Open Settings', icon: Settings, keywords: 'preferences options', shortcut: 'Ctrl ,', run: () => openSettings() },
    // Each section of Settings by its name ("Open Pages settings"); the shortcuts have their own command below
    ...SETTINGS_SECTIONS.filter((id) => id !== 'shortcuts').map((id) => {
      const m = SECTION_META[id]
      return { id: 'settings-' + id, label: id === 'about' ? 'About Lodoc' : `Open ${m.title} settings`, icon: m.icon, keywords: `settings ${m.keywords}`, run: () => openSettings(id) }
    }),
    { id: 'contrast', label: highContrast ? 'Turn high contrast off' : 'Turn high contrast on', icon: Contrast, keywords: 'accessibility a11y readable', run: () => updateAppearance({ contrast: highContrast ? 'standard' : 'more' }) },
    { id: 'motion', label: reducedMotion() ? 'Turn reduced motion off' : 'Turn reduced motion on', icon: Waves, keywords: 'accessibility a11y animation', run: () => updateAppearance({ motion: reducedMotion() ? 'full' : 'reduce' }) },
    { id: 'export', label: 'Export backup', icon: ArchiveRestore, keywords: 'all notes save download file', run: async () => { await exportProject(); emitAppEvent('backup-exported') } },
    { id: 'import-markdown', label: 'Import Markdown files…', icon: FileText, keywords: 'obsidian notion md zip migrate move', run: () => emitAppEvent('import-markdown-files') },
    // Folders can only be picked with a mouse-and-keyboard browser
    ...(matchMedia('(pointer: fine)').matches
      ? [{ id: 'import-markdown-folder', label: 'Import a Markdown folder…', icon: FolderInput, keywords: 'obsidian vault md migrate move', run: () => emitAppEvent('import-markdown-folder') }]
      : []),
    { id: 'overview', label: 'Go to Overview', icon: LayoutGrid, keywords: 'home start', run: () => openNote(null) },
    { id: 'activity', label: 'Open Activity', icon: History, keywords: 'changes log history messages notifications', run: () => openActivity() },
    { id: 'trash', label: 'Open Trash', icon: Trash2, keywords: 'deleted restore activity', run: () => openActivity('trash') },
    { id: 'guide', label: 'Getting started guide', icon: BookOpen, keywords: 'help tutorial welcome', run: async () => openNote(await openGuideNote()) },
    { id: 'first-steps', label: 'First steps', icon: ListChecks, keywords: 'help onboarding checklist tour welcome start', run: () => { showFirstSteps(); openNote(null) } },
    // Not on touch screens, which have no keys for them (with a keyboard attached, ? still opens the list)
    ...(isTouchScreen() ? [] : [{ id: 'shortcuts', label: 'Keyboard shortcuts', icon: Keyboard, keywords: 'help keys', shortcut: '?', run: () => emitAppEvent('open-shortcuts') }]),
  ]

  // Every word has to match, in any order (lib/search.ts); a part in quotes is one phrase
  const q = query.trim().toLowerCase()
  const terms = searchTerms(query)
  // What a new note made from the query would be called: as typed, without the quotes
  const typedTitle = query.trim().replace(/"/g, '').replace(/\s+/g, ' ')
  const shownActions: Action[] = terms.length
    ? [
        ...actions.filter((a) => hasAllTerms(`${a.label} ${a.keywords ?? ''}`, terms)),
        // Last, so Enter on a typed command ("dark", "trash") still runs that command; alone when nothing else matches
        ...(typedTitle
          ? [{ id: 'new-note-named', label: `New note “${typedTitle}”`, icon: FilePlus, run: async () => openNote(await createNote(newNoteFolderId, typedTitle)) }]
          : []),
      ]
    : actions
  // Single settings by name, while searching: they open Settings at that setting
  const settingMatches = terms.length
    ? SETTINGS_INDEX.filter((s) => !(getAppearance().own ? s.own === false : s.key === 'noteFont') && hasAllTerms(`${s.label} ${s.keywords} ${SECTION_META[s.section].title}`, terms)).slice(0, 5)
    : []
  const folderName = (id: string | null) => (id ? data?.folders.find((f) => f.id === id)?.name : undefined)

  let allNotes: Note[] = []
  let folders: Folder[] = []
  let boards: Board[] = []
  let tags: { tag: string; count: number }[] = []
  if (data && terms.length) {
    // Best matches first: the query in the title, then its words in the title, then in the text
    allNotes = rankNotes(data.notes, noteText, query)
    folders = data.folders.filter((f) => hasAllTerms(f.name, terms)).slice(0, 5)
    boards = data.boards.filter((b) => hasAllTerms(boardTitle(b), terms)).slice(0, 5)
    const tagTerms = terms.map((t) => t.replace(/^#/, '')).filter(Boolean)
    tags = tagCounts(data.notes).filter((t) => hasAllTerms(t.tag, tagTerms)).slice(0, 5)
  }
  // The first few notes, and a row that lists the rest (for this query only)
  const showAll = allFor === q
  const notes = showAll ? allNotes : allNotes.slice(0, NOTES_SHOWN)
  // Without a query: the most recently edited notes and boards
  const recent = data && !q
    ? [
        ...data.notes.map((n) => ({ kind: 'note' as const, item: n, at: n.updatedAt })),
        ...data.boards.map((b) => ({ kind: 'board' as const, item: b, at: b.updatedAt })),
      ]
        .sort((a, b) => b.at - a.at)
        .slice(0, 6)
    : []

  return (
    <CommandDialog
      open={open}
      onOpenChange={close}
      title="Command palette"
      description="Search notes, folders and boards, or run a command"
      // Phones: at the top, so the keyboard doesn't cover it (the list below fits what the keyboard leaves free)
      className="max-sm:top-[calc(env(safe-area-inset-top)+0.75rem)] sm:max-w-xl"
      onOpenAutoFocus={() => {
        // Runs before focus moves into the palette
        returnFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
        ran.current = false
      }}
      onCloseAutoFocus={(e) => {
        const el = returnFocus.current
        if (ran.current || !el?.isConnected) return
        e.preventDefault()
        el.focus()
      }}
    >
      <Command shouldFilter={false} loop>
        <CommandInput placeholder="Search notes or type a command…" value={query} onValueChange={setQuery} />
        <CommandList
          className="max-h-[min(60vh,420px)]"
          style={visibleHeight ? { maxHeight: `min(60vh, 420px, ${visibleHeight}px - 5.5rem - env(safe-area-inset-top))` } : undefined}
        >
          <CommandEmpty>Nothing found for "{query.trim()}"</CommandEmpty>
          {recent.length > 0 && (
            <CommandGroup heading="Recent">
              {recent.map((r) =>
                r.kind === 'note' ? (
                  <NoteItem key={'n' + r.item.id} note={r.item} folder={folderName(r.item.folderId)} onSelect={run(() => openNote(r.item.id))} />
                ) : (
                  <Item key={'b' + r.item.id} value={'board:' + r.item.id} icon={LayoutGrid} onSelect={run(() => openBoard(r.item.id))} hint="Board">
                    {boardTitle(r.item)}
                  </Item>
                ),
              )}
            </CommandGroup>
          )}
          {notes.length > 0 && (
            <CommandGroup heading="Notes">
              {notes.map((n) => (
                <NoteItem key={n.id} note={n} folder={folderName(n.folderId)} terms={terms} onSelect={run(() => openNote(n.overview ? null : n.id))} />
              ))}
              {allNotes.length > notes.length && (
                // Stays in the palette: the rest of the notes appear in place
                <CommandItem value="notes:show-all" onSelect={() => setAllFor(q)} className="text-muted-foreground" data-show-all>
                  <ChevronDown />
                  Show all {allNotes.length} notes
                </CommandItem>
              )}
            </CommandGroup>
          )}
          {folders.length > 0 && (
            <CommandGroup heading="Folders">
              {folders.map((f) => (
                <Item key={f.id} value={'folder:' + f.id} icon={FolderIcon} onSelect={run(() => openFolder(f.id))} hint={folderName(f.parentId)}>
                  {f.name}
                </Item>
              ))}
            </CommandGroup>
          )}
          {boards.length > 0 && (
            <CommandGroup heading="Boards">
              {boards.map((b) => (
                <Item key={b.id} value={'board:' + b.id} icon={LayoutGrid} onSelect={run(() => openBoard(b.id))}>
                  {boardTitle(b)}
                </Item>
              ))}
            </CommandGroup>
          )}
          {tags.length > 0 && (
            <CommandGroup heading="Tags">
              {tags.map((t) => (
                <Item key={t.tag} value={'tag:' + t.tag} icon={Hash} onSelect={run(() => openTag(t.tag))} hint={String(t.count)}>
                  {t.tag}
                </Item>
              ))}
            </CommandGroup>
          )}
          {settingMatches.length > 0 && (
            <CommandGroup heading="Settings">
              {settingMatches.map((s) => (
                <Item
                  key={s.key}
                  value={'setting:' + s.key}
                  icon={SECTION_META[s.section].icon}
                  onSelect={run(() => openSettings(s.section, s.key))}
                  hint={SECTION_META[s.section].title}
                >
                  {s.own && !getAppearance().own ? `${s.label} (own theme)` : s.label}
                </Item>
              ))}
            </CommandGroup>
          )}
          {shownActions.length > 0 && (
            <CommandGroup heading="Commands">
              {shownActions.map((a) => (
                <CommandItem key={a.id} value={'action:' + a.id} onSelect={run(a.run)}>
                  <a.icon />
                  {a.label}
                  {a.shortcut && <CommandShortcut className="pointer-coarse:hidden">{a.shortcut}</CommandShortcut>}
                </CommandItem>
              ))}
            </CommandGroup>
          )}
        </CommandList>
      </Command>
    </CommandDialog>
  )
}

function Item({
  value,
  icon: Icon,
  onSelect,
  hint,
  children,
}: {
  value: string
  icon: Icon
  onSelect: () => void
  hint?: string
  children: ReactNode
}) {
  return (
    <CommandItem value={value} onSelect={onSelect}>
      <Icon />
      <span className="min-w-0 flex-1 truncate">{children}</span>
      {hint && <span className="max-w-[40%] shrink-0 truncate text-xs text-muted-foreground">{hint}</span>}
    </CommandItem>
  )
}

/** A note with its folder, and (while searching) the text around the first match */
function NoteItem({ note, folder, terms, onSelect }: { note: Note; folder?: string; terms?: string[]; onSelect: () => void }) {
  const title = noteTitle(note)
  // Not when the title alone shows every word
  const excerpt = terms && !hasAllTerms(title, terms) ? excerptAround(noteSnippetText(note), title, terms) : null
  return (
    <CommandItem value={'note:' + note.id} onSelect={onSelect} className="items-start">
      <FileText className="mt-0.5" />
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2">
          <span className="truncate">{terms ? <Highlight text={title} terms={terms} /> : title}</span>
          {/* At most 40% of the row, so a long folder name never squeezes out the title */}
          {folder && <span className="max-w-[40%] shrink-0 truncate text-xs text-muted-foreground">{folder}</span>}
        </span>
        {excerpt && (
          <span className="block truncate text-xs text-muted-foreground">
            <Highlight text={excerpt} terms={terms!} />
          </span>
        )}
      </span>
    </CommandItem>
  )
}

/** The text with every word of the query marked */
function Highlight({ text, terms }: { text: string; terms: string[] }) {
  return (
    <>
      {splitMatches(text, terms).map((part, i) =>
        part.match ? (
          <mark key={i} className="rounded-sm bg-amber-200/70 px-0.5 text-foreground dark:bg-amber-400/30">
            {part.text}
          </mark>
        ) : (
          part.text
        ),
      )}
    </>
  )
}

/**
 * On phones, the height of what the keyboard leaves visible (the visual viewport), while the palette is open;
 * undefined elsewhere. The page itself doesn't shrink for the keyboard, so CSS alone can't tell.
 */
function useVisibleHeight(open: boolean) {
  const [height, setHeight] = useState<number>()
  useEffect(() => {
    const vv = window.visualViewport
    if (!open || !vv || !window.matchMedia('(max-width: 39.99rem)').matches) return
    const update = () => setHeight(vv.height)
    update()
    vv.addEventListener('resize', update)
    return () => {
      vv.removeEventListener('resize', update)
      setHeight(undefined)
    }
  }, [open])
  return height
}
