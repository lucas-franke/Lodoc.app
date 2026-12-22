import { useSyncExternalStore } from 'react'
import { AlertFilled } from '@/components/icons/AlertFilled'
import { useNow } from '@/hooks/useNow'
import { openSettings } from '@/hooks/useRoute'
import { cn } from '@/lib/utils'
import { syncAttention } from '@/sync/attention'
import { syncStatus } from '@/sync/runner'
import { footerRowClass, footerWarningClass } from './row-styles'

/**
 * Above Backup in the sidebar footer, only while sync with the own server needs a person (syncAttention): a refused
 * login, items that could not be sent, or nothing synced for a week. It opens the status in Settings, where it can
 * be solved, and goes with the next round that works.
 */
export function SyncRow() {
  const status = useSyncExternalStore(syncStatus.subscribe, syncStatus.get)
  const attention = syncAttention(status, useNow(60_000))
  return (
    // Always there, so screen readers hear about it when it fills
    <div role="status" className="empty:hidden">
      {attention && (
        <button
          type="button"
          onClick={() => openSettings('backup', 'syncStatus')}
          // Starts with what is shown, so it can be called by that (voice control)
          aria-label={`Sync ${attention.short}. ${attention.text}`}
          className={cn(footerRowClass, footerWarningClass)}
          data-sync-row={attention.kind}
        >
          <AlertFilled aria-hidden className="size-(--icon) shrink-0 text-amber-700 dark:text-amber-300" markClassName="text-amber-100 dark:text-sidebar" />
          <span aria-hidden className="shrink-0">
            Sync
          </span>{' '}
          <span aria-hidden className="ml-auto min-w-0 truncate text-xs font-medium">
            {attention.short}
          </span>
        </button>
      )}
    </div>
  )
}
