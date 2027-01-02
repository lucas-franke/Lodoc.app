/** A BlockNote block as stored JSON; cast to BlockNote's `Block` type at the editor boundary. */
export type StoredBlock = { type: string } & Record<string, unknown>

export interface Folder {
  id: string
  name: string
  parentId: string | null
  order: number
  createdAt: number
}

/** A cover: an uploaded image, a gradient from the palette (lib/gradients.ts) or an illustration (lib/illustrations.ts) */
export type NoteCoverValue = { assetId: string } | { gradient: string } | { illustration: string }

/** The image asset a cover uses, if it is an image. */
export const coverAssetId = (note: { cover?: NoteCoverValue | null } | undefined) =>
  note?.cover && 'assetId' in note.cover ? note.cover.assetId : undefined

export interface Note {
  id: string
  title: string
  /** BlockNote document (JSON) */
  content: StoredBlock[]
  folderId: string | null
  /** Manual position among its siblings in the sidebar (ascending; pinned notes still come first) */
  order: number
  favorite: boolean
  pinned: boolean
  /** Reserved for auto-tagging rules (not used in the UI yet) */
  tags: string[]
  /**
   * Header: an image (in the assets table) or a gradient from the palette. Missing = a generated
   * gradient is shown; null = the user removed the cover.
   */
  cover?: NoteCoverValue | null
  /** A daily journal note: the day it is for ("2026-10-20"), so "Today's journal" finds it again */
  journal?: string
  /**
   * Offered under "From template": new notes start as a copy of it (the note itself stays an ordinary note).
   * Missing = only if its title leaves the title open ("{{title}}"); read it with isTemplate (lib/templates.ts)
   */
  template?: boolean
  /** A template from another app, whose title is only its name: new notes from it ask for a title of their own */
  templateAsks?: boolean
  /** The template "Today's journal" uses: how the day is written as the title (a Moment format; '' = Lodoc's way) */
  journalTemplate?: string
  /**
   * The overview's own note, pinned there in place of a list entry (lib's getOverviewNote): not shown in the
   * sidebar, folders, the overview's lists or pickers, but searchable, with history, and in backups
   */
  overview?: boolean
  createdAt: number
  updatedAt: number
}

export interface Viewport {
  x: number
  y: number
  zoom: number
}

/** How much of a note a card shows: cover, title, preview and meta / cover and title / title only. */
export type NoteCardView = 'full' | 'cover' | 'title'
export const NOTE_CARD_VIEWS: NoteCardView[] = ['full', 'cover', 'title']

// A type alias (not an interface) so it is assignable to React Flow's Record<string, unknown> node data
type BoardNodeBase = {
  id: string
  /** Position and size in canvas coordinates */
  x: number
  y: number
  width: number
  height: number
}

/** An item on a board. Note nodes only reference a note; its content is never copied. */
export type BoardNode = BoardNodeBase &
  (
    | {
        type: 'note'
        noteId: string
        /** Missing means 'full' */
        view?: NoteCardView
        /** Height to go back to when a 'title' card is expanded again */
        restoreHeight?: number
      }
    | { type: 'text'; text: string; size: 's' | 'm' | 'l' }
    /** `alt` describes the image (a Polaroid shows it as its caption); `style` missing means 'plain' */
    | { type: 'image'; assetId: string; alt?: string; style?: 'plain' | 'polaroid' }
    /** A short thought on a coloured paper, living only on the board (unlike a note card) */
    | { type: 'sticky'; text: string; color: BoardColor }
    /** An area that groups the items on top of it; moving it moves them along. `color` missing means plain grey. */
    | { type: 'frame'; title: string; color?: BoardColor }
  )

/** The colours of sticky notes and frames: the app's pastels (--c-*-soft fills, --c-* inks), in palette order */
export const BOARD_COLORS = ['butter', 'peach', 'rose', 'lilac', 'sky', 'mint'] as const
export type BoardColor = (typeof BOARD_COLORS)[number]

/** How an arrow runs between its items; missing means straight */
export type ArrowShape = 'straight' | 'curved'

/** An arrow from one item on a board to another */
export interface BoardEdge {
  id: string
  source: string
  target: string
  label?: string
  /** Missing means straight */
  shape?: ArrowShape
}

/** A topic board: free-form canvas with references to notes, text annotations and images. */
export interface Board {
  id: string
  title: string
  /** The folder it lives in, next to notes; missing or null = top level (the sidebar's Boards section) */
  folderId?: string | null
  createdAt: number
  updatedAt: number
  viewport: Viewport
  /** The view new note cards start with (and the toolbar last applied); missing means 'full' */
  noteView?: NoteCardView
  /** Array order is the z-order (last = on top); frames always stay behind the other items */
  nodes: BoardNode[]
  /** Arrows between items; missing in boards from before arrows existed */
  edges?: BoardEdge[]
  /** Shown under Favorites; missing = no */
  favorite?: boolean
  /** Listed before the other boards; missing = no */
  pinned?: boolean
}

/** An own theme as sync carries it (sync/themes.ts): its name and values (lib/appearance.ts OwnTheme), and when it was changed */
export interface ThemeRecord {
  id: string
  name: string
  createdAt: number
  updatedAt: number
  [value: string]: unknown
}

/** One of the devices that sync, and the own theme it uses (null: a ready-made one). Each device writes only its own */
export interface DeviceRecord {
  id: string
  name: string
  type: 'desktop' | 'phone' | 'tablet' | 'service'
  theme: string | null
  updatedAt: number
}

/** Image bytes, kept out of the board document so boards stay small. */
export interface Asset {
  id: string
  blob: Blob
  mimeType: string
  name: string
  width: number
  height: number
  createdAt: number
}

/**
 * Something deleted, kept for a while so it can be restored: the deleted items themselves plus the cards their
 * notes had on other boards (those are put back too). Images stay in `assets` while an entry still uses them.
 */
/**
 * An earlier state of a note (its history, db/versions.ts): what it looked like at `at`. Images in it are
 * stored once in versionImages and referenced as "version-image:<hash>". On this device only; not in backups.
 */
export interface NoteVersion {
  id: string
  noteId: string
  at: number
  title: string
  content: StoredBlock[]
}

/** An image used by note versions, stored once however many versions show it */
export interface VersionImage {
  hash: string
  dataUrl: string
}

export interface TrashEntry {
  id: string
  kind: 'note' | 'folder' | 'board'
  /** Title of the deleted item at the time, for the trash list */
  title: string
  deletedAt: number
  notes: Note[]
  folders: Folder[]
  boards: Board[]
  /** Note cards removed from boards that were not deleted themselves, with their arrows */
  cards: { boardId: string; node: BoardNode; edges?: BoardEdge[] }[]
}

/**
 * One line in Activity: a change to the notes (created, renamed, moved, …), something deleted, or a message
 * the app showed (a toast). Kept for a while on this device only; not part of backups.
 */
export interface ActivityEntry {
  id: string
  at: number
  kind: 'change' | 'deleted' | 'message'
  /** What happened, e.g. "Created", "Moved to Trash", or the whole message */
  text: string
  /** What it happened to: linked (with its current name) while it still exists */
  item?: { type: 'note' | 'folder' | 'board'; id: string; title: string }
  level?: 'success' | 'error' | 'info'
  /** For deletions: the trash entry, as long as it can still be restored */
  trashId?: string
  /** The device it happened on (lines from before devices were recorded have none) */
  device?: { id: string; name: string; type: 'desktop' | 'phone' | 'tablet' | 'service' }
}
