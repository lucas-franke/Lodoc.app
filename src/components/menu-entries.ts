import type { MenuEntry } from './ItemMenu'

/**
 * Drops what would be useless or look odd when entries are left out conditionally: submenus with
 * nothing in them, and separators at the start, at the end or twice in a row.
 * `keepPages`: a submenu with a page of its own stays even when it has no entries (the sheet shows the page).
 */
export function tidyEntries(entries: MenuEntry[], { keepPages = false } = {}): MenuEntry[] {
  const out: MenuEntry[] = []
  for (const entry of entries) {
    if (entry.type === 'sub' && !(keepPages && entry.page) && tidyEntries(entry.entries).length === 0) continue
    if (entry.type === 'separator' && (out.length === 0 || out[out.length - 1].type === 'separator')) continue
    out.push(entry)
  }
  while (out.length && out[out.length - 1].type === 'separator') out.pop()
  return out
}
