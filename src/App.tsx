import { useLiveQuery } from 'dexie-react-hooks'
import { PanelLeftOpen, Search, SquarePen } from 'lucide-react'
import { MissingPage } from '@/components/MissingPage'
import { lazy, memo, Suspense, useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { BoardBreadcrumb } from '@/components/board/BoardBreadcrumb'
import { CommandPalette } from '@/components/CommandPalette'
import { DatabaseBlocked } from '@/components/DatabaseBlocked'
import { FirstStepsPill } from '@/components/first-steps/FirstStepsPill'
import { Breadcrumbs } from '@/components/Breadcrumbs'
import { AppDnd } from '@/components/dnd/AppDnd'
import { FolderView as FolderPage } from '@/components/folder/FolderView'
import { BoardPageActions, FolderPageActions, NotePageActions } from '@/components/PageActions'
import { SettingsDialog } from '@/components/settings/SettingsDialog'
import { usePreloadSettings } from '@/components/settings/load-settings'
import { HomeView as HomePage } from '@/components/home/HomeView'
import { Welcome } from '@/components/home/Welcome'
import { openTodaysJournal } from '@/lib/journal'
import { rememberLastNote } from '@/lib/last-note'
import { useNoteHistoryOpen } from '@/lib/note-history'
import { ActivityView as ActivityPage } from '@/components/activity/ActivityView'
import { TagView as TagPage } from '@/components/tags/TagView'
import { TemplateTitleDialog } from '@/components/TemplateTitleDialog'
import { ShortcutsDialog } from '@/components/ShortcutsDialog'
import { Sidebar as SidebarView } from '@/components/sidebar/Sidebar'
import { Tip } from '@/components/Tip'
import { Button } from '@/components/ui/button'
import { boardTitle } from '@/db/boards'
import { databaseBlocked, db } from '@/db/db'
import { createNote, noteTitle } from '@/db/notes'
import { PageBar } from '@/components/PageBar'
import { useTouchKeyboard, useTouchTyping } from '@/hooks/useTouchTyping'
import { useWideScreen } from '@/hooks/useWideScreen'
import { useSidebarMotion } from '@/hooks/useSidebarMotion'
import { useSidebarSwipe } from '@/hooks/useSidebarSwipe'
import { useDiscardUntouchedNote } from '@/hooks/useDiscardUntouchedNote'
import { useMilestones } from '@/hooks/useMilestones'
import { useMarkdownImport } from '@/hooks/useMarkdownImport'
import { openNote, openSettings, pageHash, useActivityTab, useRoute, useSettingsTab, useTagRoute, useThemeRoute } from '@/hooks/useRoute'
import { useAppEvent } from '@/lib/app-events'
import { WIDE_SCREEN } from '@/lib/appearance'
import { isTyping } from '@/lib/keyboard'
import { cn } from '@/lib/utils'

// The editor is the bulk of the bundle; load it separately so the shell appears fast
const NoteEditor = lazy(() =>
  import('@/components/editor/NoteEditor').then((m) => ({ default: memo(m.NoteEditor) })),
)

// The canvas (React Flow) is its own chunk, loaded only when a board is opened
const BoardPage = lazy(() => import('@/components/board/BoardPage').then((m) => ({ default: memo(m.default) })))

// A note's history (with a read-only editor for the preview), loaded when it is first opened
const NoteHistoryDialog = lazy(() => import('@/components/note/NoteHistoryDialog'))
const SharedThemeDialog = lazy(() => import('@/components/SharedThemeDialog'))

// The sidebar and the page only render again for their own changes, not whenever something opens here (the sidebar,
// Settings, the palette): that would hold up each of those animations by a full render of everything on screen
const Sidebar = memo(SidebarView)
const HomeView = memo(HomePage)
const FolderView = memo(FolderPage)
const ActivityView = memo(ActivityPage)
const TagView = memo(TagPage)
const WELCOME = <Welcome />

const isNarrow = () => !window.matchMedia(WIDE_SCREEN).matches
const LOADING = Symbol('loading')

export default function App() {
  const route = useRoute()
  const activityTab = useActivityTab()
  const tagRoute = useTagRoute()
  const sharedTheme = useThemeRoute()
  const settingsTab = useSettingsTab()
  usePreloadSettings()
  // A new note that was left untouched isn't kept when you move on
  useDiscardUntouchedNote(route?.type === 'note' ? route.id : null)
  // A quiet word at the 10th, 100th… note and each year of writing here
  useMilestones()
  const markdownImport = useMarkdownImport()
  const historyFor = useNoteHistoryOpen()
  const sidebar = useSidebarMotion(() => !isNarrow())
  const { open: sidebarOpen, setOpen: setSidebarOpen, panelRef, backdropRef, trailRef, pageRef } = sidebar
  const closeSidebar = useCallback(() => setSidebarOpen(false), [setSidebarOpen])
  // On a narrow screen the sidebar covers the board, so close it once a note has been dropped there
  const onNoteDropped = useCallback(() => isNarrow() && setSidebarOpen(false), [setSidebarOpen])
  const [paletteOpen, setPaletteOpen] = useState(false)
  const [shortcutsOpen, setShortcutsOpen] = useState(false)
  // Once the page is scrolled, a hairline under the header marks where the content runs out of view
  // (remembered per page, so a newly opened page starts without it)
  const [scrolledPage, setScrolledPage] = useState<string | null>(null)
  const scrolled = scrolledPage === pageHash()
  useAppEvent('open-shortcuts', useCallback(() => setShortcutsOpen(true), []))
  useAppEvent('open-palette', useCallback(() => setPaletteOpen(true), []))
  // useLiveQuery keeps returning the previous result while a new route's query runs, so each
  // result carries the route it belongs to. Otherwise the old note's editor would briefly stay
  // on screen under the new URL, and anything typed in that moment would land in the wrong note.
  const routeKey = route ? `${route.type}:${route.id}` : ''
  const page = useLiveQuery(
    async () => ({
      key: routeKey,
      note: route?.type === 'note' ? await db.notes.get(route.id) : undefined,
      folder: route?.type === 'folder' ? await db.folders.get(route.id) : undefined,
      board: route?.type === 'board' ? await db.boards.get(route.id) : undefined,
    }),
    [routeKey],
    LOADING,
  )
  const loading = page === LOADING || page.key !== routeKey
  // Nothing can load while another tab holds an older version of the database open: say so, rather than an empty page
  const blocked = useSyncExternalStore(databaseBlocked.subscribe, databaseBlocked.get)
  const note = loading ? undefined : page.note
  const folder = loading ? undefined : page.folder
  const board = loading ? undefined : page.board
  const current = loading
    ? undefined
    : note
      ? { type: 'note' as const, note }
      : folder
        ? { type: 'folder' as const, folder }
        : board
          ? { type: 'board' as const, board }
          : undefined

  // The overview offers to continue with the note you had open last
  useEffect(() => {
    if (route?.type === 'note') rememberLastNote(route.id)
  }, [route])

  // The overview's own note lives on the overview, not as a page of its own
  const onOverviewNote = current?.type === 'note' && !!current.note.overview
  useEffect(() => {
    if (onOverviewNote) openNote(null)
  }, [onOverviewNote])

  // On small screens the sidebar is an overlay; close it once a page is opened (any page: a note, Activity,
  // a tag, the overview, and Settings, which opens over the page)
  useEffect(() => {
    const onHashChange = () => isNarrow() && setSidebarOpen(false)
    window.addEventListener('hashchange', onHashChange)
    return () => window.removeEventListener('hashchange', onHashChange)
  }, [setSidebarOpen])

  // The format bar on touch screens is fixed to the screen: on a tablet it starts where the page does, beside the
  // docked sidebar (index.css)
  const mainRef = useRef<HTMLElement>(null)
  useEffect(() => {
    const main = mainRef.current
    // Only where there is such a bar: the variable reaches every element, so setting it costs a restyle of the page
    if (!main || !(navigator.maxTouchPoints > 0 || 'ontouchstart' in window)) return
    const observer = new ResizeObserver(() => document.documentElement.style.setProperty('--main-left', `${main.getBoundingClientRect().left}px`))
    observer.observe(main)
    return () => observer.disconnect()
  }, [])

  const onBoard = current?.type === 'board'
  const wide = useWideScreen()
  // A header that floats over the page instead of taking a row above it: on boards, and on wide screens on the pages
  // that only have one while the sidebar is hidden (overview, Activity, tags), so they don't jump as it comes and goes
  const headerFloats = onBoard || (wide && !route)
  // Scrolled, the page's text runs behind the buttons of a floating header
  const overScrolled = headerFloats && !onBoard && scrolled ? 'rounded-lg bg-background' : undefined
  const typing = useTouchTyping()
  const keyboard = useTouchKeyboard()
  // Boards pan with sideways swipes, so the edge swipe doesn't open the sidebar there
  useSidebarSwipe({ open: sidebarOpen, setOpen: setSidebarOpen, canOpen: !onBoard, enabled: isNarrow })

  // New notes go into the folder you're looking at (or the current note's folder)
  const newNoteFolderId =
    current?.type === 'note' ? current.note.folderId : current?.type === 'folder' ? current.folder.id : null
  // The same words as the sidebar's pencil
  const newNoteFolder = useLiveQuery(() => (newNoteFolderId ? db.folders.get(newNoteFolderId) : undefined), [newNoteFolderId])
  const newNoteLabel = newNoteFolder ? `New note in "${newNoteFolder.name}"` : 'New unfiled note'

  useEffect(() => {
    const onKeyDown = async (e: KeyboardEvent) => {
      // An open menu has the keyboard (its own typeahead and Escape), so app shortcuts wait until it closes.
      // Another dialog open (not the palette): only the palette toggle and the sidebar still work.
      if (document.querySelector('[role="menu"]')) return
      const dialog = document.querySelector('[role="dialog"], [role="alertdialog"]')
      const otherDialog = !!dialog && !dialog.querySelector('[cmdk-input]')
      const mod = e.ctrlKey || e.metaKey
      if (otherDialog && !(mod && (e.key === '\\' || e.key.toLowerCase() === 'k'))) return
      if (mod && e.altKey && e.key.toLowerCase() === 'n') {
        e.preventDefault()
        openNote(await createNote(newNoteFolderId))
      } else if (mod && e.altKey && e.code === 'KeyJ') {
        e.preventDefault()
        openNote(await openTodaysJournal())
      } else if (mod && e.key === '\\') {
        e.preventDefault()
        setSidebarOpen((open) => !open)
      } else if (mod && !e.altKey && e.key.toLowerCase() === 'k') {
        // Leave Ctrl+K to the editor when text is selected there (it creates a link)
        const inEditor = (e.target as HTMLElement | null)?.closest?.('.bn-editor')
        if (inEditor && !window.getSelection()?.isCollapsed) return
        e.preventDefault()
        setPaletteOpen((open) => !open)
      } else if (mod && !e.altKey && e.key === ',') {
        e.preventDefault()
        openSettings()
      } else if (e.key === '?' && !mod && !isTyping(e.target)) {
        e.preventDefault()
        setShortcutsOpen(true)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [newNoteFolderId, setSidebarOpen])

  return (
    <AppDnd onNoteDroppedOnCanvas={onNoteDropped}>
      <div data-app-shell className="flex h-dvh overflow-hidden bg-background text-foreground safe-area-padding">
        {sidebar.mounted && (
          <>
            <div
              ref={panelRef}
              // On its way out it takes no clicks or focus any more
              inert={!sidebarOpen}
              // Beside the page only while open: once it leaves, the page has the whole width and it lies over it
              data-docked={sidebarOpen ? '' : undefined}
              data-hidden={sidebar.hidden ? '' : undefined}
              className="fixed inset-y-0 left-0 z-40 floating:p-2 data-hidden:invisible wide:floating:pr-0 wide:data-docked:relative wide:data-docked:z-auto"
              // the gap around a floating sidebar is part of the page, so it gets the page texture (not on boards)
              data-texture-surface={current?.type === 'board' ? undefined : 'frame'}
            >
              <Sidebar onCollapse={closeSidebar} />
            </div>
            <div ref={backdropRef} inert={!sidebarOpen} data-sidebar-backdrop data-hidden={sidebar.hidden ? '' : undefined} className="fixed inset-0 z-30 bg-black/30 data-hidden:hidden wide:hidden" onClick={closeSidebar} />
          </>
        )}

        <main
          ref={mainRef}
          className="relative flex min-w-0 flex-1 flex-col"
          data-board={onBoard ? '' : undefined}
          // the texture covers the page; a board (header included) stays plain so it reads as one canvas with dots
          data-texture-surface={onBoard ? undefined : ''}
        >
          {/* Notes, folders and boards show their titles as editable inputs, so they get a real heading for screen
              readers; the other pages (overview, Activity, tags) have a visible h1 of their own */}
          {current && (
            <h1 className="sr-only">
              {current.type === 'note' ? noteTitle(current.note) : current.type === 'folder' ? current.folder.name : boardTitle(current.board)}
            </h1>
          )}
          {/* Only notes, folders and boards (route) put breadcrumbs and actions in the header; elsewhere it would
              be an empty bar, so it is left out, unless it holds the "Show sidebar" button (under a phone's sidebar it
              stays, so the page doesn't move) */}
          {(route || !sidebarOpen || !wide) && (
            <header
              className={cn(
                // icons-lg: the header's buttons (sidebar, star, ⋯) carry 20px icons
                'icons-lg flex h-12 shrink-0 items-center gap-1 border-b border-transparent px-3 text-sm transition-colors',
                scrolled && current && !onBoard && 'border-border',
                // Level with a floating sidebar's top. On the header itself, not the page around it, so pages without a
                // header (Overview, Activity) scroll right up to the window's edge
                !headerFloats && 'wide:floating:mt-2',
                // The canvas or page runs behind a floating header: only its controls take clicks
                headerFloats && 'pointer-events-none absolute inset-x-0 top-0 z-10 *:pointer-events-auto wide:floating:top-2',
              )}
            >
              {(!sidebarOpen || !wide) && (
                <Tip label="Show sidebar" shortcut="Ctrl \">
                  <Button variant="ghost" size="icon-sm" className={overScrolled} onClick={() => setSidebarOpen(true)} aria-label="Show sidebar">
                    <PanelLeftOpen />
                  </Button>
                </Tip>
              )}
              <div ref={trailRef} className="flex min-w-0 items-center">
                {current?.type === 'note' && (
                  <Breadcrumbs folderId={current.note.folderId} current={noteTitle(current.note)} />
                )}
                {current?.type === 'folder' && (
                  <Breadcrumbs folderId={current.folder.parentId} current={current.folder.name} />
                )}
                {current?.type === 'board' && <BoardBreadcrumb board={current.board} />}
              </div>
              <div className={cn('ml-auto flex shrink-0 items-center gap-1', overScrolled)}>
                {/* While the sidebar is hidden, its two top actions are here, with the same icons (on a phone: at the
                    bottom, PageBar). Boards keep their own toolbar. */}
                {!sidebarOpen && !onBoard && wide && (
                  <>
                    <Tip label="Search" shortcut="Ctrl K">
                      <Button variant="ghost" size="icon-sm" onClick={() => setPaletteOpen(true)} aria-label="Search and commands" data-header-search>
                        <Search />
                      </Button>
                    </Tip>
                    <Tip label={newNoteLabel} shortcut="Ctrl Alt N">
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        onClick={async () => openNote(await createNote(newNoteFolderId))}
                        aria-label="New note"
                        aria-description={newNoteLabel}
                        data-header-new-note
                      >
                        <SquarePen />
                      </Button>
                    </Tip>
                  </>
                )}
                {current?.type === 'note' && <NotePageActions note={current.note} />}
                {current?.type === 'folder' && <FolderPageActions folder={current.folder} />}
                {current?.type === 'board' && <BoardPageActions board={current.board} />}
              </div>
            </header>
          )}

          {/* Boards are full-bleed and pan/zoom themselves, so the page itself must not scroll */}
          <div
            ref={pageRef}
            className={onBoard ? 'min-h-0 flex-1 overflow-hidden' : '@container min-h-0 flex-1 overflow-y-auto narrow:page-fade'}
            onScroll={(e) => setScrolledPage(e.currentTarget.scrollTop > 4 ? pageHash() : null)}
          >
            {blocked ? (
              <DatabaseBlocked />
            ) : loading ? null : current?.type === 'note' ? (
              <Suspense fallback={null}>
                <NoteEditor key={current.note.id} note={current.note} />
              </Suspense>
            ) : current?.type === 'folder' ? (
              <FolderView key={current.folder.id} folder={current.folder} />
            ) : current?.type === 'board' ? (
              <Suspense fallback={null}>
                <BoardPage key={current.board.id} board={current.board} />
              </Suspense>
            ) : activityTab ? (
              <ActivityView tab={activityTab} />
            ) : tagRoute !== null ? (
              <TagView key={tagRoute} tag={tagRoute} />
            ) : route ? (
              <MissingPage key={routeKey} type={route.type} id={route.id} />
            ) : (
              // No page open: an overview once there is content, the welcome before that
              <HomeView empty={WELCOME} />
            )}
          </div>
          {/* The first steps, small, for whoever came straight into a note (components/first-steps) */}
          {!blocked && (current?.type === 'note' || current?.type === 'folder') && <FirstStepsPill />}
          {!wide && !onBoard && !blocked && !typing && !keyboard && settingsTab === null && (
            <PageBar
              newNoteLabel={newNoteLabel}
              onSearch={() => setPaletteOpen(true)}
              onNewNote={async () => openNote(await createNote(newNoteFolderId))}
            />
          )}
        </main>
      </div>
      <SettingsDialog tab={settingsTab} />
      <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} newNoteFolderId={newNoteFolderId} />
      <ShortcutsDialog open={shortcutsOpen} onOpenChange={setShortcutsOpen} />
      <TemplateTitleDialog />
      {markdownImport.element}
      {sharedTheme !== null && (
        <Suspense fallback={null}>
          <SharedThemeDialog code={sharedTheme} />
        </Suspense>
      )}
      {historyFor && (
        <Suspense fallback={null}>
          <NoteHistoryDialog key={historyFor} noteId={historyFor} />
        </Suspense>
      )}
    </AppDnd>
  )
}
