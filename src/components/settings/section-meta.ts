import { ArchiveRestore, Info, Keyboard, Palette, PenLine, type LucideIcon } from 'lucide-react'
import type { ComponentType } from 'react'
import { UniversalAccess } from '@/components/icons/UniversalAccess'
import type { SettingsSection } from '@/hooks/useRoute'

/**
 * The sections of Settings: their names, a line on what each holds and an icon, for the section list, the
 * command palette and the page's heading. Light on purpose (no section's code), so the palette can use it
 * without loading Settings. A new section is a line here, its id in SETTINGS_SECTIONS (hooks/useRoute.ts) and its
 * component in SettingsView.
 */
export const SECTION_META: Record<
  SettingsSection,
  { title: string; description: string; icon: LucideIcon | ComponentType<{ className?: string }>; keywords: string }
> = {
  appearance: {
    title: 'Appearance',
    description: 'Theme and colours, text size and the sidebar',
    icon: Palette,
    keywords: 'theme custom own share look color mode pages notes typography writing paper texture',
  },
  editor: {
    title: 'Editor',
    description: "What you can type in a note, dates and times, and today's journal",
    icon: PenLine,
    keywords: 'writing typing notes general preferences date time language region journal emoji tags links templates',
  },
  accessibility: {
    title: 'Accessibility',
    description: 'Contrast and motion, from your system or set here',
    icon: UniversalAccess,
    keywords: 'a11y',
  },
  backup: {
    title: 'Backup & sync',
    description: 'Your own server for all your devices, backups, and notes from other apps',
    icon: ArchiveRestore,
    keywords: 'export restore import markdown storage sync couchdb self-hosted server devices livesync obsidian cloud folder',
  },
  shortcuts: {
    title: 'Keyboard shortcuts',
    description: 'Every key that does something in Lodoc',
    icon: Keyboard,
    keywords: 'keys hotkeys',
  },
  about: {
    title: 'About Lodoc',
    description: 'Version, what is new, and where your notes live',
    icon: Info,
    keywords: 'version help docs privacy',
  },
}
