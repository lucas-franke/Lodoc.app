import { ThemeProvider } from 'next-themes'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { ConfirmProvider } from '@/components/ConfirmDialog'
import { Notifications } from '@/components/Notifications'
import { TooltipProvider } from '@/components/ui/tooltip'
import './index.css'
import App from './App.tsx'
import { applySavedAppearance, startWithSiteLook } from '@/hooks/useAppearance'
import { setAssetSource } from '@/hooks/useAssetUrl'
import { databaseBlocked, db } from '@/db/db'
import { purgeOldTrash } from '@/db/trash'
import { purgeOldActivity } from '@/db/activity'
import { discardLeftoverNotes } from '@/db/notes'
import { startAutoBackup } from '@/lib/auto-backup'
import { shrinkNoteImages } from '@/lib/shrink-note-images'
import { pruneVersions } from '@/db/versions'
import { followThemeColor, keepInstalledColor } from '@/lib/theme-color'
import { markScrollbars } from '@/lib/scrollbars'
import { collectShared, markArrived, takeShared } from '@/lib/collect'
import { openTodaysJournal, takeJournalFromUrl } from '@/lib/journal'
import { notify } from '@/lib/notify'
import { createFromUrl } from '@/lib/new-from-url'
import { startSync } from '@/sync/runner'

// Images in notes, covers and boards come from the database
setAssetSource((id) => db.assets.get(id).then((asset) => asset?.blob))
// The theme picked on the About page, for a new Lodoc
startWithSiteLook()
// Appearance settings (font, corners, …) are applied before the first render, so nothing jumps
applySavedAppearance()
markScrollbars()
// The phone's status bar matches the page background (tint, dark mode), and so does an installed app's bottom bar on Android
followThemeColor(keepInstalledColor)
// Deleted items older than the trash period are removed for good
void purgeOldTrash()
// Activity keeps the last 90 days
void purgeOldActivity()
// Empty notes an earlier session ended on (a reload, a closed app) aren't kept
const openNoteId = /^#\/note\/([^/]+)/.exec(location.hash)?.[1]
void discardLeftoverNotes(openNoteId ? decodeURIComponent(openNoteId) : null)
// Automatic backups into a folder, if the user set them up
void startAutoBackup()
// Images added to notes before uploads were compressed are shrunk once, in the background
void shrinkNoteImages()
// Sync with the user's own server, if one is set up (Settings › Backup & sync)
void startSync().catch(() => undefined)
// Note history: versions past their time, or of notes that are gone, are cleared a little after start
window.setTimeout(() => void pruneVersions().catch(() => undefined), 5000)

// Works offline once loaded (and can be installed as an app); only in the built app, not during development
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => void navigator.serviceWorker.register('./sw.js'))
}

// A file dropped where nothing takes it would make the browser open it in place of the app: ignore it instead
const isFileDrag = (e: DragEvent) => !!e.dataTransfer?.types.includes('Files')
window.addEventListener('dragover', (e) => {
  if (!isFileDrag(e) || e.defaultPrevented) return
  e.preventDefault()
  e.dataTransfer!.dropEffect = 'none'
})
window.addEventListener('drop', (e) => {
  if (isFileDrag(e)) e.preventDefault()
})

// Ask the browser not to evict IndexedDB under storage pressure
void navigator.storage?.persist?.()

let rendered = false
const render = () => {
  if (rendered) return
  rendered = true
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      {/* next-themes renders an inline script against a flash of the wrong theme, meant for server rendering: React
          never runs a script it renders on the client. Marked as data, so React doesn't warn about it either. */}
      <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange scriptProps={{ type: 'application/json' }}>
        <TooltipProvider delayDuration={400}>
          <ConfirmProvider>
            <App />
          </ConfirmProvider>
          {/* Toasts stay until dismissed (each has a close button); bottom-center keeps them clear of the board's + button and zoom bar */}
          <Notifications />
        </TooltipProvider>
      </ThemeProvider>
    </StrictMode>,
  )
}
// While another tab holds the database (db/db.ts), what start() waits for can't finish yet: the app shows meanwhile,
// and says so; the note asked for opens once the database does
const stopWaiting = databaseBlocked.subscribe(() => {
  if (!databaseBlocked.get()) return
  stopWaiting()
  render()
})

// Opened from another app's share sheet: what was shared (text, a link, images) goes into the collect note
// first, which then opens
async function start() {
  const shared = await takeShared().catch(() => null)
  if (shared) {
    try {
      const { noteId, title, created, added } = await collectShared(shared)
      location.hash = `#/note/${encodeURIComponent(noteId)}`
      if (added) markArrived(noteId)
      render()
      if (!added) notify('Nothing to add: the share had no text, link or image')
      else if (created) notify(`Things you share to Lodoc are collected in "${title}". To collect in another note, choose "Collect here" in its menu.`, { level: 'success' })
      else notify(`Added to "${title}"`, { level: 'success' })
    } catch {
      render()
      notify('Could not add what was shared', { level: 'error' })
    }
  } else if (takeJournalFromUrl()) {
    // The app icon's "Today's journal" shortcut
    await openTodaysJournal()
      .then((id) => (location.hash = `#/note/${encodeURIComponent(id)}`))
      .finally(render)
  } else {
    // The About page's note card (?note=…&text=…&task=…), a new board (?board) and the Getting started note (?guide)
    const failed = await createFromUrl().then(
      () => false,
      () => true,
    )
    render()
    if (failed) notify('Could not create the new note', { level: 'error' })
  }
}
void start()
