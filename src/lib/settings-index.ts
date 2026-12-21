import type { SettingsSection } from '@/hooks/useRoute'

/**
 * Every setting by name, so the command palette finds "serif" or "dark mode" and opens Settings right at it. The
 * key is the row's data-setting attribute in its section (SettingRow's `setting`).
 */
export const SETTINGS_INDEX: { key: string; label: string; section: SettingsSection; keywords: string }[] = [
  { key: 'style', label: 'Style', section: 'appearance', keywords: 'friendly tactile quiet soft neumorphic neumorphism shadow depth colorful colourful playful plain minimal' },
  { key: 'mode', label: 'Light or dark mode', section: 'appearance', keywords: 'theme dark light system night' },
  { key: 'tint', label: 'Tint', section: 'appearance', keywords: 'color colour neutral orange sand rose sage sky periwinkle blue lavender' },
  { key: 'gradient', label: 'Gradient', section: 'appearance', keywords: 'background glow' },
  { key: 'colorOn', label: 'Tint: background, accent or both', section: 'appearance', keywords: 'tinted accent buttons color colour background surfaces' },
  { key: 'sidebar', label: 'Sidebar style', section: 'appearance', keywords: 'floating connected' },
  { key: 'corners', label: 'Corners', section: 'appearance', keywords: 'radius rounded sharp round' },
  { key: 'uiGrain', label: 'Grain', section: 'appearance', keywords: 'noise texture interface' },
  { key: 'pageFont', label: 'Page font', section: 'appearance', keywords: 'serif sans typeface' },
  { key: 'textSize', label: 'Text size', section: 'appearance', keywords: 'bigger smaller large larger small zoom scale accessibility readable' },
  { key: 'texture', label: 'Page texture', section: 'appearance', keywords: 'paper laid dots grid shapes memphis pattern background' },
  { key: 'contrast', label: 'Contrast', section: 'accessibility', keywords: 'high contrast readable' },
  { key: 'motion', label: 'Motion', section: 'accessibility', keywords: 'reduce animation' },
  { key: 'backupFile', label: 'Backup file', section: 'backup', keywords: 'export import json' },
  { key: 'autoBackup', label: 'Automatic backup to a folder', section: 'backup', keywords: 'folder computer' },
  { key: 'import', label: 'Import Markdown', section: 'backup', keywords: 'obsidian notion zip md' },
  { key: 'storage', label: 'Keep data safe', section: 'backup', keywords: 'storage persist browser space' },
  { key: 'syncServer', label: 'Sync with your own server', section: 'backup', keywords: 'couchdb self-hosted devices livesync cloud' },
  { key: 'syncStatus', label: 'Sync status', section: 'backup', keywords: 'sync now disconnect' },
  { key: 'syncDevice', label: 'Name of this device', section: 'backup', keywords: 'device computer phone activity who changed' },
  { key: 'serverBackup', label: 'Daily backup on your server', section: 'backup', keywords: 'sync couchdb restore history snapshot' },
  { key: 'version', label: 'Version', section: 'about', keywords: 'release changelog' },
]
