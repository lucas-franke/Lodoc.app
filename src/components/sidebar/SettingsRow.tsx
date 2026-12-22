import { Settings } from 'lucide-react'
import { preloadSettings } from '@/components/settings/load-settings'
import { settingsHash } from '@/hooks/useRoute'
import { rowClass, rowLinkClass } from './row-styles'

/** The sidebar footer's way into Settings, above Backup. It opens over the page, whose own row stays the marked one */
export function SettingsRow() {
  return (
    <div className={rowClass(false)}>
      <a
        href={settingsHash()}
        aria-haspopup="dialog"
        aria-keyshortcuts="Control+Comma"
        onPointerEnter={preloadSettings}
        onFocus={preloadSettings}
        className={rowLinkClass}
        style={{ paddingLeft: '0.5rem' }}
      >
        <Settings aria-hidden className="size-(--icon) shrink-0 text-muted-foreground friendly:text-lilac" />
        <span className="min-w-0 flex-1 truncate">Settings</span>
      </a>
    </div>
  )
}
