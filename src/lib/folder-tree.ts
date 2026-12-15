import type { Folder } from '@/db/schema'

export function sortFolders(folders: Folder[]) {
  return [...folders].sort((a, b) => a.order - b.order || a.name.localeCompare(b.name))
}

/** Folders in tree order with their depth, e.g. for "Move to…" menus. */
export function flattenFolders(
  folders: Folder[],
  parentId: string | null = null,
  depth = 0,
): { folder: Folder; depth: number }[] {
  return sortFolders(folders.filter((f) => f.parentId === parentId)).flatMap((folder) => [
    { folder, depth },
    ...flattenFolders(folders, folder.id, depth + 1),
  ])
}

/** Folders from the root down to `folderId` (inclusive). */
export function folderPath(folders: Folder[], folderId: string | null): Folder[] {
  const byId = new Map(folders.map((f) => [f.id, f]))
  const path: Folder[] = []
  const seen = new Set<string>()
  for (let id = folderId; id && !seen.has(id); id = byId.get(id)?.parentId ?? null) {
    seen.add(id)
    const folder = byId.get(id)
    if (folder) path.unshift(folder)
  }
  return path
}

/** Folder names compare without case or surrounding spaces ("Projects" and " projects" are one folder) */
const sameName = (a: string, b: string) => a.trim().toLocaleLowerCase() === b.trim().toLocaleLowerCase()

/**
 * Where a typed path like "Work/Projects/New" leads: the existing folders it walks through from the top and the
 * names still to create below the last of them. Null when the path is empty or passes through a folder in `exclude`
 * (a folder can't be moved into itself).
 */
export function resolveFolderPath(
  folders: Folder[],
  path: string,
  exclude: Set<string> = new Set(),
): { parentId: string | null; existing: Folder[]; missing: string[] } | null {
  const names = path
    .split('/')
    .map((n) => n.trim())
    .filter(Boolean)
  if (!names.length) return null
  const existing: Folder[] = []
  let parentId: string | null = null
  let i = 0
  for (; i < names.length; i++) {
    const match = sortFolders(folders.filter((f) => f.parentId === parentId)).find((f) => sameName(f.name, names[i]))
    if (!match) break
    if (exclude.has(match.id)) return null
    existing.push(match)
    parentId = match.id
  }
  return { parentId, existing, missing: names.slice(i) }
}

/** Folders whose name contains `query` (case ignored), in tree order */
export function searchFolders(folders: Folder[], query: string): { folder: Folder; depth: number }[] {
  const q = query.trim().toLocaleLowerCase()
  if (!q) return []
  return flattenFolders(folders).filter(({ folder }) => folder.name.toLocaleLowerCase().includes(q))
}
