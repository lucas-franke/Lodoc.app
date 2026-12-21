import { ChevronRight, Cloud, CloudUpload, FileJson, FileText, FolderInput, FolderArchive, Loader2, type LucideIcon } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { formatSize } from '@/components/settings/sync-state'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { exportBackup } from '@/hooks/useBackupStatus'
import { useImportFile } from '@/hooks/useImportFile'
import { openSettings } from '@/hooks/useRoute'
import { emitAppEvent } from '@/lib/app-events'
import { downloadAllAsZip } from '@/lib/downloads'
import { formatDateTime } from '@/lib/format'
import { notify } from '@/lib/notify'
import { backUpOnServer, downloadBackupFromServer, listBackupsOnServer } from '@/sync/runner'
import type { ServerBackup } from '@/sync/server-backup'

// Import and Export from the sidebar's backup menu: each a dialog with every way in or out, grouped, one row each
// (an icon, a name, a line on what it is for). Markdown sits beside the backup file, so it is found where people
// look for it. With sync on, the server's latest backups are there to bring back, and a backup can be made there now.

/** How many of the server's backups the dialog lists (the rest are in Settings) */
const LISTED_BACKUPS = 5

/** One way in or out: a row that does it when chosen */
function Choice({
  icon: Icon,
  title,
  hint,
  busy,
  disabled,
  onClick,
}: {
  icon: LucideIcon
  title: ReactNode
  hint?: ReactNode
  busy?: boolean
  disabled?: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className="group flex w-full items-center gap-3 px-3 py-2.5 text-left outline-none transition-colors hover:bg-accent focus-visible:bg-accent focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:ring-inset disabled:pointer-events-none disabled:opacity-60"
    >
      <span className="grid size-9 shrink-0 place-items-center rounded-md bg-muted text-muted-foreground group-hover:text-foreground">
        {busy ? <Loader2 aria-hidden className="size-(--icon) animate-spin" /> : <Icon aria-hidden className="size-(--icon)" />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium">{title}</span>
        {hint && <span className="block text-sm text-muted-foreground">{hint}</span>}
      </span>
      <ChevronRight aria-hidden className="size-(--icon) shrink-0 text-muted-foreground" />
    </button>
  )
}

/** A group of choices under a small heading, as one card */
function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section aria-label={title} className="min-w-0 space-y-1.5">
      <h3 className="px-1 text-xs font-medium text-muted-foreground">{title}</h3>
      <div className="divide-y overflow-hidden rounded-lg border">{children}</div>
    </section>
  )
}

/**
 * Import: a Lodoc backup (a file, or one of the server's) or notes from other apps as Markdown. Render it once and
 * keep it mounted: it also holds the file chooser and the dialog that asks how to bring a backup in.
 */
export function ImportChoices({ open, onOpenChange, synced }: { open: boolean; onOpenChange: (open: boolean) => void; synced: boolean }) {
  const importFile = useImportFile()
  // The server's backups, fetched each time the dialog opens (null: loading; a string: it could not be reached)
  const [backups, setBackups] = useState<ServerBackup[] | string | null>(null)
  const [restoring, setRestoring] = useState<string | null>(null)
  useEffect(() => {
    if (!open || !synced) return
    let live = true
    listBackupsOnServer().then(
      (list) => live && setBackups(list),
      () => live && setBackups('Your server could not be reached'),
    )
    return () => {
      live = false
      setBackups(null)
    }
  }, [open, synced])

  const close = () => onOpenChange(false)
  const restore = async (backup: ServerBackup) => {
    setRestoring(backup.id)
    try {
      const file = await downloadBackupFromServer(backup)
      close()
      await importFile.open(file)
    } catch (error) {
      notify(error instanceof Error ? error.message : String(error), { level: 'error' })
    } finally {
      setRestoring(null)
    }
  }
  const folderPicker = typeof matchMedia !== 'undefined' && matchMedia('(pointer: fine)').matches

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="gap-5 sm:max-w-md" data-import-choices>
          <DialogHeader>
            <DialogTitle>Import</DialogTitle>
            <DialogDescription>Bring back a backup, or bring in notes from another app.</DialogDescription>
          </DialogHeader>
          <Group title="Lodoc backup">
            <Choice
              icon={FileJson}
              title="Backup file"
              hint="A .json file exported from Lodoc"
              onClick={() => {
                close()
                importFile.pick()
              }}
            />
          </Group>
          {synced && (
            <Group title="On your server">
              {backups === null ? (
                <p className="flex items-center gap-2 px-3 py-3 text-sm text-muted-foreground">
                  <Loader2 aria-hidden className="size-4 animate-spin" /> Loading…
                </p>
              ) : typeof backups === 'string' ? (
                <p className="px-3 py-3 text-sm text-(--warning)">{backups}</p>
              ) : backups.length ? (
                <>
                  {backups.slice(0, LISTED_BACKUPS).map((backup) => (
                    <Choice
                      key={backup.id}
                      icon={Cloud}
                      title={formatDateTime(backup.createdAt || Date.parse(backup.day))}
                      hint={[backup.device, formatSize(backup.size)].filter(Boolean).join(' · ')}
                      busy={restoring === backup.id}
                      disabled={!!restoring}
                      onClick={() => void restore(backup)}
                    />
                  ))}
                  {backups.length > LISTED_BACKUPS && (
                    <button
                      type="button"
                      className="w-full px-3 py-2 text-left text-sm text-muted-foreground outline-none hover:bg-accent hover:text-foreground focus-visible:bg-accent"
                      onClick={() => {
                        close()
                        openSettings('backup', 'serverBackup')
                      }}
                    >
                      All {backups.length} backups…
                    </button>
                  )}
                </>
              ) : (
                <p className="px-3 py-3 text-sm text-muted-foreground">None yet. The first one comes with the next sync.</p>
              )}
            </Group>
          )}
          <Group title="From other apps">
            <Choice
              icon={FileText}
              title="Markdown files"
              hint=".md files, or a .zip, e.g. a Notion export"
              onClick={() => {
                close()
                emitAppEvent('import-markdown-files')
              }}
            />
            {folderPicker && (
              <Choice
                icon={FolderInput}
                title="A Markdown folder"
                hint="With subfolders and images, e.g. an Obsidian vault"
                onClick={() => {
                  close()
                  emitAppEvent('import-markdown-folder')
                }}
              />
            )}
          </Group>
        </DialogContent>
      </Dialog>
      {importFile.element}
    </>
  )
}

/** Export: the backup file, every note as Markdown, and (with sync on) a backup on the server now */
export function ExportChoices({ open, onOpenChange, synced }: { open: boolean; onOpenChange: (open: boolean) => void; synced: boolean }) {
  const [busy, setBusy] = useState(false)
  const close = () => onOpenChange(false)
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="gap-5 sm:max-w-md" data-export-choices>
        <DialogHeader>
          <DialogTitle>Export</DialogTitle>
          <DialogDescription>Keep a copy, or take your notes to another app.</DialogDescription>
        </DialogHeader>
        <Group title="Lodoc backup">
          <Choice
            icon={FileJson}
            title="Backup file"
            hint="Everything, to bring back into Lodoc (.json)"
            onClick={() => {
              close()
              void exportBackup()
            }}
          />
          {synced && (
            <Choice
              icon={CloudUpload}
              title="Back up on your server now"
              hint="Replaces today’s backup there"
              busy={busy}
              disabled={busy}
              onClick={() => {
                setBusy(true)
                void backUpOnServer({ force: true })
                  .then(
                    () => {
                      notify('Backed up on your server', { level: 'success' })
                      close()
                    },
                    (error: unknown) => notify(`Could not back up: ${error instanceof Error ? error.message : String(error)}`, { level: 'error' }),
                  )
                  .finally(() => setBusy(false))
              }}
            />
          )}
        </Group>
        <Group title="For other apps">
          <Choice
            icon={FolderArchive}
            title="Markdown"
            hint="Every note as a text file, in its folders (.zip)"
            onClick={() => {
              close()
              void downloadAllAsZip()
            }}
          />
        </Group>
      </DialogContent>
    </Dialog>
  )
}
