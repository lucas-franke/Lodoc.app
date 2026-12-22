import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { ArrowRight, CalendarDays, Plus } from 'lucide-react'
import { BoardCard, CardSection, FolderCard, NoteCard } from '@/components/folder/FolderView'
import { CardViewToggle } from '@/components/note/CardViewToggle'
import { Buddy } from '@/components/Buddy'
import { NewMenu } from '@/components/NewMenu'
import { OverviewPad } from './OverviewPad'
import { FirstSteps } from '@/components/first-steps/FirstSteps'
import { NoteCover } from '@/components/note/NoteCover'
import { Button } from '@/components/ui/button'
import { sortBoards } from '@/db/boards'
import { db } from '@/db/db'
import { createNote, isListed, latestNotesIn, notePreview, noteTitle, sortNotes } from '@/db/notes'
import type { Board, Folder, Note } from '@/db/schema'
import { useNoteCardView } from '@/hooks/useNoteCardView'
import { openNote } from '@/hooks/useRoute'
import { sortFolders } from '@/lib/folder-tree'
import { resolveCover } from '@/lib/cover'
import { formatRelative } from '@/lib/format'
import { openTodaysJournal } from '@/lib/journal'
import { readLastNote } from '@/lib/last-note'

const RECENT_COUNT = 8

/** The start page: shows an overview of everything once there is something to show. */
export function HomeView({ empty }: { empty: React.ReactNode }) {
  const notes = useLiveQuery(() => db.notes.filter(isListed).toArray(), [], undefined as Note[] | undefined)
  const folders = useLiveQuery(() => db.folders.toArray(), [], undefined as Folder[] | undefined)
  const boards = useLiveQuery(() => db.boards.toArray(), [], undefined as Board[] | undefined)
  const [cardView, setCardView] = useNoteCardView()
  const [hello] = useState(() => greeting(new Date().getHours()))

  if (!notes || !folders || !boards) return null // still loading
  if (!notes.length && !folders.length && !boards.length) return empty

  const favorites = sortNotes(notes.filter((n) => n.favorite))
  const favoriteBoards = sortBoards(boards.filter((b) => b.favorite))
  const recent = [...notes].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, RECENT_COUNT)
  // The note you had open last, or else the latest edit; an empty note isn't worth continuing
  const hasSomething = (n: Note) => n.title !== '' || n.content.length > 0
  const last = notes.find((n) => n.id === readLastNote())
  const continueWith = last && hasSomething(last) ? last : recent.find(hasSomething)
  const topFolders = sortFolders(folders.filter((f) => f.parentId === null))
  const counts = (id: string) => ({
    notes: notes.filter((n) => n.folderId === id).length,
    folders: folders.filter((f) => f.parentId === id).length,
    latest: latestNotesIn(notes, id),
  })
  const toggle = <CardViewToggle value={cardView} onChange={setCardView} label="Card view" />

  return (
    // Wider on large screens, for more columns of cards
    <div className="mx-auto w-full max-w-4xl px-4 pt-12 pb-32 sm:px-12 2xl:max-w-6xl">
      <div className="flex items-end justify-between gap-4">
        <div>
          <p className="mb-1 text-sm text-muted-foreground" data-greeting>
            {hello}
          </p>
          <h1 className="font-page text-4xl font-bold tracking-tight">Overview</h1>
        </div>
        <OverviewBuddies />
      </div>

      <OverviewPad />

      {continueWith && <ContinueCard note={continueWith} />}

      <FirstSteps />

      <div className="mt-4 flex flex-wrap gap-2">
        <Button onClick={async () => openNote(await createNote())}>
          <Plus /> New note
        </Button>
        <Button variant="outline" onClick={async () => openNote(await openTodaysJournal())}>
          <CalendarDays className="friendly:text-peach" /> Today's journal
        </Button>
        <NewMenu />
      </div>

      {favorites.length + favoriteBoards.length > 0 && (
        <CardSection title="Favorites" sectionKey="overview-favorites" row>
          {favorites.map((note) => (
            <NoteCard key={note.id} note={note} view={cardView} />
          ))}
          {favoriteBoards.map((board) => (
            <BoardCard key={board.id} board={board} />
          ))}
        </CardSection>
      )}

      {recent.length > 0 && (
        <CardSection title="Recently edited" sectionKey="overview-recent" action={toggle} row>
          {recent.map((note) => (
            <NoteCard key={note.id} note={note} view={cardView} />
          ))}
        </CardSection>
      )}

      {topFolders.length > 0 && (
        <CardSection title="Folders" sectionKey="overview-folders" row>
          {topFolders.map((folder) => (
            <FolderCard key={folder.id} folder={folder} view={cardView} {...counts(folder.id)} />
          ))}
        </CardSection>
      )}

      {boards.length > 0 && (
        <CardSection title="Boards" sectionKey="overview-boards" row>
          {sortBoards(boards).map((board) => (
            <BoardCard key={board.id} board={board} />
          ))}
        </CardSection>
      )}
    </div>
  )
}

/**
 * With the characters on: three buddies beside the heading, awake in the day and sleepy late at night (lib/buddies.ts).
 * Decorative only.
 */
function OverviewBuddies() {
  const [late] = useState(() => {
    const hour = new Date().getHours()
    return hour >= 23 || hour < 5
  })
  return (
    <div aria-hidden className="hidden shrink-0 items-end characters:flex">
      <Buddy playful shape="arch" color="sky" face={late ? 'calm' : 'happy'} className="size-11" />
      <Buddy playful shape="bloom" color="butter" face={late ? 'calm' : 'glad'} className="-ml-1.5 size-9 -rotate-6" />
      <Buddy playful shape="pebble" color="peach" face={late ? 'calm' : 'wink'} className="-ml-1 mb-3 size-7 rotate-12" />
    </div>
  )
}

/** A word by time of day above the overview */
function greeting(hour: number) {
  if (hour >= 5 && hour < 12) return 'Good morning'
  if (hour >= 12 && hour < 18) return 'Good afternoon'
  if (hour >= 18 && hour < 23) return 'Good evening'
  return 'Late night writing?'
}

/** The note you had open last (or else the one edited last), as the obvious way back into your work */
function ContinueCard({ note }: { note: Note }) {
  const cover = resolveCover(note)
  const preview = notePreview(note, 140)
  return (
    <a
      href={`#/note/${encodeURIComponent(note.id)}`}
      data-continue
      className="group mt-4 flex items-center gap-3 rounded-xl border bg-card p-2.5 pr-4 shadow-xs outline-none transition-colors hover:border-ring/60 hover:bg-accent/40 focus-visible:ring-2 focus-visible:ring-ring/60"
    >
      {cover ? (
        <NoteCover cover={cover} className="size-12 shrink-0 rounded-lg" />
      ) : (
        <span aria-hidden className="size-12 shrink-0 rounded-lg bg-muted" />
      )}
      <span className="min-w-0 flex-1">
        <span className="block text-xs text-muted-foreground">Continue where you left off</span>
        <span className="block truncate font-page text-base leading-snug font-semibold">{noteTitle(note)}</span>
        <span className="block truncate text-xs text-muted-foreground">
          Edited {formatRelative(note.updatedAt)}
          {preview && ` · ${preview}`}
        </span>
      </span>
      <ArrowRight aria-hidden className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
    </a>
  )
}
