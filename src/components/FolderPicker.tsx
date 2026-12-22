import { useLiveQuery } from 'dexie-react-hooks'
import { ChevronRight, Folder as FolderIcon, FolderOpen, FolderPlus, Inbox, Search, X } from 'lucide-react'
import { useMemo, useRef, useState, type ReactNode } from 'react'
import { db } from '@/db/db'
import { createFolder, descendantIds } from '@/db/folders'
import { isListed } from '@/db/notes'
import type { Folder } from '@/db/schema'
import { folderPath, resolveFolderPath, searchFolders, sortFolders } from '@/lib/folder-tree'
import { cn } from '@/lib/utils'

/**
 * Picks the folder to move something to, for touch screens (in the item sheet, see ActionSheet): a search field that
 * can also create the folder typed ("Work/New" makes "New" inside "Work"), and the folder tree with folders that
 * open and close and how much is in each.
 */
const NONE = new Set<string>()

export function FolderPicker({
  current,
  exclude = NONE,
  onPick,
}: {
  /** Where the item is now (null: in no folder) */
  current: string | null
  /** Folders it can't go to (a folder itself and its subfolders) */
  exclude?: Set<string>
  onPick: (folderId: string | null) => void
}) {
  const folders = useLiveQuery(() => db.folders.toArray(), [], [] as Folder[])
  const counts = useItemCounts(folders)
  const [query, setQuery] = useState('')
  const input = useRef<HTMLInputElement>(null)
  // The way to where the item is now starts open
  const [expanded, setExpanded] = useState(() => new Set<string>())
  const [opened, setOpened] = useState(false)
  if (!opened && folders.length) {
    setOpened(true)
    setExpanded(new Set(folderPath(folders, current).map((f) => f.id)))
  }

  const allowed = useMemo(() => folders.filter((f) => !exclude.has(f.id)), [folders, exclude])
  const children = useMemo(() => {
    const map = new Map<string | null, Folder[]>()
    for (const f of sortFolders(allowed)) map.set(f.parentId, [...(map.get(f.parentId) ?? []), f])
    return map
  }, [allowed])

  const searching = query.trim() !== ''
  const matches = useMemo(() => searchFolders(allowed, query), [allowed, query])
  const toCreate = searching ? resolveFolderPath(folders, query, exclude) : null

  const create = async () => {
    if (!toCreate) return
    let parentId = toCreate.parentId
    for (const name of toCreate.missing) parentId = await createFolder(name, parentId)
    onPick(parentId)
  }

  const toggle = (id: string) =>
    setExpanded((prev) => {
      const next = new Set(prev)
      if (!next.delete(id)) next.add(id)
      return next
    })

  const rows = (parentId: string | null, depth: number): ReactNode[] =>
    (children.get(parentId) ?? []).flatMap((folder) => {
      const open = expanded.has(folder.id)
      const hasChildren = !!children.get(folder.id)?.length
      return [
        <PickerRow
          key={folder.id}
          inTree
          depth={depth}
          icon={open && hasChildren ? FolderOpen : FolderIcon}
          label={folder.name}
          count={counts.get(folder.id)}
          isCurrent={folder.id === current}
          onPick={() => onPick(folder.id)}
          expander={
            hasChildren ? { open, onToggle: () => toggle(folder.id), label: `${open ? 'Close' : 'Open'} ${folder.name}` } : undefined
          }
        />,
        ...(open ? rows(folder.id, depth + 1) : []),
      ]
    })

  const byId = new Map(folders.map((f) => [f.id, f]))
  const parentPath = (folder: Folder) =>
    folderPath(folders, folder.parentId)
      .map((f) => f.name)
      .join(' / ')

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="px-3 pb-2">
        <label className="flex h-11 items-center gap-2 rounded-xl bg-muted px-3 text-muted-foreground focus-within:ring-2 focus-within:ring-ring/50">
          <Search className="size-(--icon-sm) shrink-0" aria-hidden />
          <input
            ref={input}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== 'Enter') return
              e.preventDefault()
              // Enter takes the only match, or creates what was typed
              if (matches.length === 1 && !toCreate?.missing.length) onPick(matches[0].folder.id)
              else if (toCreate?.missing.length) void create()
              else if (toCreate) onPick(toCreate.parentId)
            }}
            placeholder="Find or create a folder"
            aria-label="Find or create a folder"
            enterKeyHint="go"
            autoCapitalize="sentences"
            className="h-full min-w-0 flex-1 bg-transparent text-base text-foreground outline-none placeholder:text-muted-foreground"
          />
          {query && (
            <button
              type="button"
              aria-label="Clear"
              className="-mr-1.5 grid size-8 place-items-center rounded-full"
              onClick={() => {
                setQuery('')
                input.current?.focus()
              }}
            >
              <X className="size-(--icon-sm)" />
            </button>
          )}
        </label>
        {searching && <p className="mt-1.5 px-1 text-xs text-muted-foreground">Use / for a folder inside another, e.g. Work/Ideas</p>}
      </div>

      <div role="list" aria-label="Folders" className="scroll-driven:scroll-fade-b min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 pb-2">
        {searching ? (
          <>
            {toCreate && toCreate.missing.length > 0 && (
              <PickerRow
                icon={FolderPlus}
                label={`Create “${toCreate.missing.join(' / ')}”`}
                hint={toCreate.existing.length ? `in ${toCreate.existing.map((f) => f.name).join(' / ')}` : undefined}
                accent
                onPick={() => void create()}
              />
            )}
            {matches.map(({ folder }) => (
              <PickerRow
                key={folder.id}
                icon={FolderIcon}
                label={folder.name}
                hint={folder.parentId && byId.has(folder.parentId) ? parentPath(folder) : undefined}
                count={counts.get(folder.id)}
                isCurrent={folder.id === current}
                onPick={() => onPick(folder.id)}
              />
            ))}
            {!matches.length && !toCreate?.missing.length && (
              <p className="px-3 py-6 text-center text-sm text-muted-foreground">No folder can take it there</p>
            )}
          </>
        ) : (
          <>
            <PickerRow inTree icon={Inbox} label="No folder" isCurrent={current === null} onPick={() => onPick(null)} />
            {rows(null, 0)}
            <PickerRow
              inTree
              icon={FolderPlus}
              label="New folder…"
              accent
              onPick={() => {
                // Its name is typed into the search field, which then offers to create it
                input.current?.focus()
              }}
            />
          </>
        )}
      </div>
    </div>
  )
}

/** How many notes and boards each folder holds, its subfolders included */
function useItemCounts(folders: Folder[]) {
  const direct = useLiveQuery(
    async () => {
      const map = new Map<string, number>()
      const add = (id: string | null | undefined) => id && map.set(id, (map.get(id) ?? 0) + 1)
      await db.notes.each((n) => isListed(n) && add(n.folderId))
      await db.boards.each((b) => add(b.folderId))
      return map
    },
    [],
    new Map<string, number>(),
  )
  return useMemo(() => {
    const total = new Map<string, number>()
    for (const f of folders) {
      let sum = 0
      for (const id of descendantIds(folders, f.id)) sum += direct.get(id) ?? 0
      total.set(f.id, sum)
    }
    return total
  }, [folders, direct])
}

function PickerRow({
  icon: Icon,
  label,
  hint,
  count,
  depth = 0,
  inTree,
  isCurrent,
  accent,
  expander,
  onPick,
}: {
  icon: typeof FolderIcon
  label: string
  hint?: string
  count?: number
  depth?: number
  /** In the tree, rows leave room for the chevron so names line up; search results don't */
  inTree?: boolean
  isCurrent?: boolean
  accent?: boolean
  expander?: { open: boolean; onToggle: () => void; label: string }
  onPick: () => void
}) {
  return (
    <div role="listitem" className="flex items-center" style={{ paddingLeft: `${depth * 1.25}rem` }}>
      {/* The chevron is its own target: opening a folder doesn't move anything */}
      {expander ? (
        <button
          type="button"
          aria-expanded={expander.open}
          aria-label={expander.label}
          onClick={expander.onToggle}
          className="grid size-11 shrink-0 place-items-center rounded-lg text-muted-foreground active:bg-accent"
        >
          <ChevronRight className={cn('size-(--icon-sm) transition-transform', expander.open && 'rotate-90')} />
        </button>
      ) : (
        <span className={inTree ? 'w-11 shrink-0' : 'w-2 shrink-0'} aria-hidden />
      )}
      <button
        type="button"
        disabled={isCurrent}
        onClick={onPick}
        className={cn(
          'flex min-h-12 min-w-0 flex-1 items-center gap-3 rounded-lg pr-3 text-left text-base active:bg-accent disabled:opacity-60',
          accent && 'text-primary',
        )}
      >
        <Icon className="size-5 shrink-0 opacity-80" aria-hidden />
        <span className="min-w-0 flex-1">
          <span className="block truncate">{label}</span>
          {hint && <span className="block truncate text-xs text-muted-foreground">{hint}</span>}
        </span>
        {isCurrent ? (
          <span className="shrink-0 text-xs text-muted-foreground">Current</span>
        ) : (
          count !== undefined && (
            <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground tabular-nums" aria-label={`${count} items`}>
              {count}
            </span>
          )
        )}
      </button>
    </div>
  )
}
