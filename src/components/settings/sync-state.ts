import { useSyncExternalStore } from 'react'
import { formatRelative } from '@/lib/format'
import { getSyncConfig, syncStatus } from '@/sync/runner'
import type { ServerBackup } from '@/sync/server-backup'

// Shared by the server part of Settings › Backup & sync (SyncSettings.tsx) and the overview above it (BackupSettings.tsx)

/** Sync's state for Settings: the status, the saved settings, and whether a server is in use */
export function useSyncState() {
  const status = useSyncExternalStore(syncStatus.subscribe, syncStatus.get)
  const config = getSyncConfig()
  const on = status.phase !== 'off' && !!config?.enabled
  return { status, config, on, serverBackup: on && config?.serverBackup !== false }
}

/** "today 09:14 · by Laptop" for a backup on the server */
export function describeServerBackup(backup: ServerBackup, now: number) {
  return `${formatRelative(backup.createdAt, now)}${backup.device ? ` · by ${backup.device}` : ''}`
}

/** The size of a backup file: 1.4 MB, 12 KB */
export const formatSize = (bytes: number) =>
  bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`
