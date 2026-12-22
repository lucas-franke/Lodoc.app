import { useLiveQuery } from 'dexie-react-hooks'
import { CircleCheck, Download, FileText, Folder, FolderInput, FolderSync, RefreshCw, Server, ShieldCheck, TriangleAlert, Upload, X } from 'lucide-react'
import type { ReactNode } from 'react'
import { SettingRow, SettingsPanel } from '@/components/settings/controls'
import { ServerSync } from '@/components/settings/SyncSettings'
import { describeServerBackup, useSyncState } from '@/components/settings/sync-state'
import { useStorageUsed } from '@/components/settings/useStorageUsed'
import { Button } from '@/components/ui/button'
import { db } from '@/db/db'
import { exportBackup, useBackupStatus, usePersistedStorage } from '@/hooks/useBackupStatus'
import { useImportFile } from '@/hooks/useImportFile'
import { emitAppEvent } from '@/lib/app-events'
import { autoBackupSupported, backUpNow, chooseBackupFolder, resumeAutoBackup, stopAutoBackup, useAutoBackup } from '@/lib/auto-backup'
import { formatRelative } from '@/lib/format'
import { getLastExport } from '@/lib/project-file'
import { cn } from '@/lib/utils'
import { syncAttention } from '@/sync/attention'

/** Buttons in a row: outlined at 3:1 like every control here */
const OUTLINE = 'border-control-border'

/**
 * Settings › Backup & sync: first where the notes are kept safe (each place in a row, done or not), then the places
 * themselves: your own server (sync, and a backup there every day), the backup file, a folder on this device;
 * then notes from other apps and how safe the data is in this browser. With a server, the folder is optional.
 * The sidebar's Backup menu keeps the quick export and imports.
 */
export function BackupSettings() {
  const hasNotes = useLiveQuery(async () => (await db.notes.count()) > 0, [], false)
  const { auto, status, urgent, now } = useBackupStatus(hasNotes)
  const sync = useSyncState()
  const importFile = useImportFile()
  const persisted = usePersistedStorage()
  const used = useStorageUsed()

  return (
    <div className="space-y-8">
      <KeptSafe now={now} />

      <ServerSync importFile={importFile.open} />

      <SettingsPanel title="Backup file">
        <SettingRow
          label="Notes, boards, images and your look"
          hint={
            // With automatic backup on, its "Last saved" below is the status
            auto.status === 'off' && !sync.serverBackup ? (
              <span className={cn(urgent && 'text-(--warning)')} data-backup-status>
                {status}
              </span>
            ) : (
              'As one .json file'
            )
          }
          setting="backupFile"
        >
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" className={OUTLINE} onClick={() => void exportBackup()}>
              <Download /> Export backup
            </Button>
            <Button variant="outline" size="sm" className={OUTLINE} onClick={importFile.pick}>
              <Upload /> Import backup…
            </Button>
          </div>
        </SettingRow>
      </SettingsPanel>

      <SettingsPanel
        title="Folder on this device"
        hint={sync.serverBackup ? 'Optional: your server keeps a backup every day' : 'A backup into a folder, whenever something changes'}
      >
        {auto.status === 'off' ? (
          <SettingRow
            label={sync.serverBackup ? 'Also back up to a folder' : 'Back up to a folder'}
            hint={autoBackupSupported ? 'The newest 7 backups are kept' : 'Needs Chrome or Edge, on a computer or Android'}
            setting="autoBackup"
          >
            {autoBackupSupported && (
              <Button variant="outline" size="sm" className={OUTLINE} onClick={() => void chooseBackupFolder()}>
                <FolderSync /> Choose a folder…
              </Button>
            )}
          </SettingRow>
        ) : (
          <>
            <SettingRow
              label="Folder"
              setting="autoBackup"
              hint={
                // The place the user chose, set apart from the text around it
                <span
                  className="mt-1 inline-flex max-w-full items-center gap-1.5 rounded-md bg-muted px-2 py-1 text-sm font-medium text-foreground"
                  title={auto.folder}
                  data-backup-folder
                >
                  <Folder aria-hidden className="size-(--icon-sm) shrink-0 text-muted-foreground" />
                  <span className="truncate">{auto.folder}</span>
                </span>
              }
            >
              <Button variant="outline" size="sm" className={OUTLINE} onClick={() => void chooseBackupFolder()}>
                Change…
              </Button>
            </SettingRow>
            {auto.status === 'paused' ? (
              <SettingRow
                label="Status"
                hint={
                  <span className="text-(--warning)" data-auto-backup-status>
                    Paused. The browser asks once per visit before writing here.
                  </span>
                }
              >
                <Button variant="outline" size="sm" className={OUTLINE} onClick={() => void resumeAutoBackup()}>
                  <RefreshCw /> Resume
                </Button>
              </SettingRow>
            ) : (
              <SettingRow
                label="Last saved"
                hint={
                  <span className={cn(auto.error && 'text-(--warning)')} data-auto-backup-status>
                    {auto.error ? `Could not save: ${auto.error}` : auto.lastSaved ? formatRelative(auto.lastSaved, now) : 'Not yet'}
                  </span>
                }
              >
                <Button variant="outline" size="sm" className={OUTLINE} onClick={() => void backUpNow()}>
                  <RefreshCw /> Back up now
                </Button>
              </SettingRow>
            )}
            <SettingRow label="Keep backing up" hint="The newest 7 backups are kept; older automatic ones are removed.">
              <Button variant="ghost" size="sm" onClick={() => void stopAutoBackup()}>
                <X /> Stop
              </Button>
            </SettingRow>
          </>
        )}
      </SettingsPanel>

      <SettingsPanel title="Import" hint="Notes from other apps, as Markdown">
        <SettingRow label="Markdown files" hint=".md files, or a .zip (e.g. a Notion export)" setting="import">
          <Button variant="outline" size="sm" className={OUTLINE} onClick={() => emitAppEvent('import-markdown-files')}>
            <FileText /> Import files…
          </Button>
        </SettingRow>
        {/* Folders can only be picked with a mouse-and-keyboard browser */}
        <div className="pointer-coarse:hidden">
          <SettingRow label="A Markdown folder" hint="With its subfolders and images (e.g. an Obsidian vault)">
            <Button variant="outline" size="sm" className={OUTLINE} onClick={() => emitAppEvent('import-markdown-folder')}>
              <FolderInput /> Import folder…
            </Button>
          </SettingRow>
        </div>
      </SettingsPanel>

      <SettingsPanel title="In this browser" hint={used !== null ? `Using ${used}, stored only in this browser` : 'Stored only in this browser'}>
        {persisted.supported ? (
          persisted.value ? (
            // Granted for good (browsers can't hand it back): a status, not a switch that can't be moved
            <SettingRow label="Kept safe" hint="The browser won't clear your notes when space runs low." setting="storage">
              <ShieldCheck aria-hidden data-persist-status className="size-(--icon) shrink-0 text-(--success)" />
            </SettingRow>
          ) : (
            <SettingRow
              label="Keep data safe"
              setting="storage"
              hint={
                <>
                  Asks the browser not to clear your notes when space runs low.
                  {persisted.denied && (
                    <span className="mt-1 block text-(--warning)" role="status">
                      The browser didn't allow it yet. It often does once Lodoc is installed or used more.
                    </span>
                  )}
                </>
              }
            >
              <Button variant="outline" size="sm" className={OUTLINE} onClick={() => void persisted.request()}>
                <ShieldCheck /> Keep data safe
              </Button>
            </SettingRow>
          )
        ) : (
          <SettingRow label="Your notes" hint="Saved in this browser on this device, never sent to a server." setting="storage">
            {null}
          </SettingRow>
        )}
      </SettingsPanel>
      {importFile.element}
    </div>
  )
}

/** Done, or something to look at, at the end of a row of the overview */
function Mark({ ok }: { ok: boolean }) {
  return ok ? (
    <CircleCheck aria-label="Done" className="size-(--icon) shrink-0 text-(--success)" />
  ) : (
    <TriangleAlert aria-label="Needs a look" className="size-(--icon) shrink-0 text-(--warning)" />
  )
}

/** Scrolls to a place further down and marks it, as search does */
function goTo(setting: string) {
  const row = document.querySelector<HTMLElement>(`[data-setting="${setting}"]`)
  row?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  row?.querySelector<HTMLElement>('input, button')?.focus({ preventScroll: true })
}

/**
 * The overview at the top: every place the notes are kept safe in a row, with how it stands. A server (sync and a
 * backup a day) is offered first: it covers both at once; the folder and the file are there for Lodoc without one.
 */
function KeptSafe({ now }: { now: number }) {
  const { status, config, on, serverBackup } = useSyncState()
  const auto = useAutoBackup()
  const lastExport = getLastExport()
  const backup = status.backup

  const places: ReactNode[] = []
  if (on) {
    const host = config ? config.url.replace(/^https?:\/\//i, '') : ''
    // The same rule as the sidebar's Sync row, so they never say different things
    const attention = syncAttention(status, now)
    const ok = status.phase !== 'error' && !attention
    places.push(
      <SettingRow
        key="server"
        label="Your own server"
        hint={
          <span className={cn(!ok && 'text-(--warning)')}>
            {attention ? attention.text : status.phase === 'error' ? status.error : status.phase === 'offline' ? `${host} · waiting for it` : `${host} · synced ${status.lastSync ? formatRelative(status.lastSync, now) : 'just now'}`}
          </span>
        }
      >
        <Mark ok={ok} />
      </SettingRow>,
      <SettingRow
        key="server-backup"
        label="Daily backup on the server"
        hint={
          <span className={cn(serverBackup && backup?.error && 'text-(--warning)')}>
            {!serverBackup
              ? 'Turned off'
              : backup?.error
                ? `Could not back up: ${backup.error}`
                : backup?.last
                  ? describeServerBackup(backup.last, now)
                  : 'Comes with the next sync'}
          </span>
        }
      >
        {serverBackup ? <Mark ok={!backup?.error} /> : <span />}
      </SettingRow>,
    )
  } else {
    places.push(
      <SettingRow key="server" label="Your own server" hint="Your notes on all your devices, and a backup there every day">
        <Button variant="outline" size="sm" className={OUTLINE} onClick={() => goTo('syncServer')}>
          <Server /> Set up…
        </Button>
      </SettingRow>,
    )
  }
  if (auto.status !== 'off')
    places.push(
      <SettingRow
        key="folder"
        label="Folder on this device"
        hint={
          <span className={cn((auto.status === 'paused' || auto.error) && 'text-(--warning)')}>
            {auto.status === 'paused'
              ? `“${auto.folder}” · paused`
              : auto.error
                ? `“${auto.folder}” · could not save`
                : `“${auto.folder}” · ${auto.lastSaved ? formatRelative(auto.lastSaved, now) : 'not yet'}`}
          </span>
        }
      >
        <Mark ok={auto.status === 'on' && !auto.error} />
      </SettingRow>,
    )
  else if (!on && autoBackupSupported)
    places.push(
      <SettingRow key="folder" label="Folder on this device" hint="Without a server: a backup whenever something changes">
        <Button variant="outline" size="sm" className={OUTLINE} onClick={() => void chooseBackupFolder()}>
          <FolderSync /> Choose a folder…
        </Button>
      </SettingRow>,
    )
  places.push(
    <SettingRow key="file" label="Backup file" hint={lastExport ? `Last saved ${formatRelative(lastExport, now)}` : 'Not saved yet'}>
      <Button variant="outline" size="sm" className={OUTLINE} onClick={() => void exportBackup()}>
        <Download /> Export
      </Button>
    </SettingRow>,
  )

  const safe = (serverBackup && !backup?.error) || (auto.status === 'on' && !auto.error)
  return (
    <SettingsPanel
      title="Where your notes are kept safe"
      hint={
        safe
          ? serverBackup
            ? 'On your server, with a backup there every day'
            : 'In a folder on this device, whenever something changes'
          : 'So far only in this browser. A server of your own keeps them safe and on all your devices.'
      }
    >
      {places}
    </SettingsPanel>
  )
}
