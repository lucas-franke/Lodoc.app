import { useCallback, useEffect, useState, useSyncExternalStore } from 'react'
import { emitAppEvent, useAppEvent } from '@/lib/app-events'
import { useAutoBackup } from '@/lib/auto-backup'
import { useEditorSettings } from '@/lib/editor-settings'
import { formatRelative } from '@/lib/format'
import { notify } from '@/lib/notify'
import { exportProject, getLastExport } from '@/lib/project-file'
import { getSyncConfig, syncStatus } from '@/sync/runner'

const EXPORT_REMINDER_DAYS = 7
/** After this long (or never, once there are notes) the status line itself turns amber */
const EXPORT_WARNING_DAYS = 30
const DAY = 24 * 60 * 60 * 1000

/**
 * Where the backups stand, for the sidebar's Backup button and Settings → Backup & sync: the last export, the
 * automatic backup into a folder, the daily backup on the sync server, and whether a reminder is due. A backup on
 * the server counts like an export, so with one each day no reminder comes.
 */
export function useBackupStatus(hasNotes: boolean) {
  // The dates here follow a change in Settings, which opens over the page
  useEditorSettings()
  const [lastExport, setLastExport] = useState(getLastExport)
  // "Now" for the status text; refreshed when a menu opens and after an export
  const [now, setNow] = useState(Date.now)
  const refresh = useCallback(() => {
    setLastExport(getLastExport())
    setNow(Date.now())
  }, [])
  // An export from anywhere (the palette, the menu, Settings) updates every status line
  useAppEvent('backup-exported', refresh)

  const auto = useAutoBackup()
  const sync = useSyncExternalStore(syncStatus.subscribe, syncStatus.get)
  const onServer = sync.phase !== 'off' && getSyncConfig()?.serverBackup !== false
  const serverBackup = onServer ? sync.backup?.last?.createdAt : undefined
  const latest = Math.max(lastExport ?? 0, serverBackup ?? 0) || null
  const paused = auto.status === 'paused'
  const autoError = auto.status === 'on' && !!auto.error
  // "Backed up 3 days ago" (by hand, into the folder or on the server)
  const status = paused
    ? 'Backup paused'
    : autoError
      ? 'Backup failed'
      : latest
        ? `Backed up ${formatRelative(latest, now)}${latest === serverBackup ? ' on your server' : ''}`
        : 'Never backed up'
  // Beside the word "Backup" in the sidebar: just the when ("3 days ago"), or what is wrong
  const short = paused ? 'Paused' : autoError ? 'Failed' : latest ? formatRelative(latest, now) : 'Never'
  const overdue = paused || autoError || (hasNotes && (!latest || now - latest > EXPORT_REMINDER_DAYS * DAY))
  const urgent = paused || autoError || (hasNotes && (!latest || now - latest > EXPORT_WARNING_DAYS * DAY))

  return { auto, status, short, overdue, urgent, now, refresh, onServer, synced: sync.phase !== 'off' }
}

/** Saves the backup file and tells every status line */
export async function exportBackup() {
  await exportProject()
  emitAppEvent('backup-exported')
}

/**
 * Whether the browser keeps this site's data when storage runs low (navigator.storage.persist). A one-way
 * request: once granted, a site can't hand it back. `denied`: asked in this visit, and the browser said no.
 */
export function usePersistedStorage() {
  const supported = typeof navigator !== 'undefined' && !!navigator.storage?.persist
  const [value, setValue] = useState(false)
  const [denied, setDenied] = useState(false)
  useEffect(() => {
    if (supported) void navigator.storage.persisted().then(setValue)
  }, [supported])
  const request = async () => {
    const granted = await navigator.storage.persist()
    setValue(granted)
    setDenied(!granted)
    // A no is shown in Settings itself, next to the button
    if (granted) notify('Your notes are now kept safe in this browser', { level: 'success' })
  }
  return { supported, value, denied, request }
}
