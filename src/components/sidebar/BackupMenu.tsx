import { ArchiveRestore, Cloud, Download, Settings, Upload } from 'lucide-react'
import { useState } from 'react'
import { ExportChoices, ImportChoices } from '@/components/BackupDialogs'
import { AlertFilled } from '@/components/icons/AlertFilled'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { useBackupStatus } from '@/hooks/useBackupStatus'
import { openSettings } from '@/hooks/useRoute'
import { cn } from '@/lib/utils'

/**
 * The sidebar footer's control for backups: a row with where they stand, and a short menu: Export…, Import… (each a
 * dialog with every way out or in, Markdown included) and the settings. Only names in the menu; the dialogs and
 * Settings say what each is for. Grey while all is well; amber with a filled alert icon once a backup is due (none
 * yet, a week since the last, or the automatic backup paused or failing), so it is noticed. With the daily backup on
 * the sync server, a cloud stands for it.
 */
export function BackupMenu({ hasNotes }: { hasNotes: boolean }) {
  const { status, short, overdue, refresh, onServer, synced } = useBackupStatus(hasNotes)
  const [dialog, setDialog] = useState<'import' | 'export' | null>(null)
  const show = (which: 'import' | 'export') => (open: boolean) => setDialog(open ? which : null)

  return (
    <>
      <DropdownMenu onOpenChange={(open) => open && refresh()}>
        <DropdownMenuTrigger asChild>
          {/* A row like Settings above it: Backup, and on the right when the last one was made */}
          <button
            type="button"
            aria-label={`Backup. ${status}${overdue ? ', backup recommended' : ''}`}
            className={cn(
              'flex h-9 w-full items-center gap-2 rounded-md pr-2 pl-2 text-sm text-sidebar-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring/60 pointer-coarse:h-10',
              overdue
                ? 'bg-amber-100 text-amber-900 hover:bg-amber-200/70 data-[state=open]:bg-amber-200/70 dark:bg-amber-400/15 dark:text-amber-200 dark:hover:bg-amber-400/25'
                : 'hover:bg-sidebar-accent data-[state=open]:bg-sidebar-accent',
            )}
            data-backup-pill
            data-overdue={overdue || undefined}
          >
            {/* Filled, so it shows at this size; the "!" in the row's color */}
            {overdue ? (
              <AlertFilled aria-hidden className="size-(--icon) shrink-0 text-amber-700 dark:text-amber-300" markClassName="text-amber-100 dark:text-sidebar" />
            ) : onServer ? (
              <Cloud aria-hidden className="size-(--icon) shrink-0 text-muted-foreground friendly:text-peach" />
            ) : (
              <ArchiveRestore aria-hidden className="size-(--icon) shrink-0 text-muted-foreground friendly:text-peach" />
            )}
            <span aria-hidden className="shrink-0">
              Backup
            </span>
            <span aria-hidden className={cn('ml-auto min-w-0 truncate text-xs', overdue ? 'font-medium' : 'text-muted-foreground')}>
              {short}
            </span>
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent side="top" align="start" className="w-56">
          <DropdownMenuItem onSelect={() => setDialog('export')}>
            <Download /> Export…
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => setDialog('import')}>
            <Upload /> Import…
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => openSettings('backup')}>
            <Settings /> Backup & sync settings…
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <ExportChoices open={dialog === 'export'} onOpenChange={show('export')} synced={synced} />
      <ImportChoices open={dialog === 'import'} onOpenChange={show('import')} synced={synced} />
    </>
  )
}
