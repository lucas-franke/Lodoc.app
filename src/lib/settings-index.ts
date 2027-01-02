import type { SettingsSection } from '@/hooks/useRoute'

/** The groups of settings in an own theme's panel, one shown at a time */
export type OwnGroup = 'colour' | 'shape' | 'fonts' | 'texture'

/**
 * Every setting by name, so the command palette finds "serif" or "dark mode" and opens Settings right at it. The
 * key is the row's data-setting attribute in its section (SettingRow's `setting`). `own`: only there with an
 * own theme in use; with another one, search says so and opens Settings at the themes. `own: false`: only there without one.
 * `group`: the group of an own theme's panel it is in, which search opens first.
 */
export const SETTINGS_INDEX: { key: string; label: string; section: SettingsSection; keywords: string; own?: boolean; group?: OwnGroup }[] = [
  { key: 'theme', label: 'Theme', section: 'appearance', keywords: 'style friendly tactile neutral quiet custom own randomize soft neumorphic neumorphism shadow depth colorful colourful playful plain minimal' },
  { key: 'ownThemes', label: 'Your themes', section: 'appearance', keywords: 'new own custom theme share link randomize' },
  { key: 'mode', label: 'Light or dark mode', section: 'appearance', keywords: 'theme dark light system night' },
  { key: 'tint', label: 'Tint', section: 'appearance', group: 'colour', keywords: 'color colour grey gray neutral none orange sand rose sage sky periwinkle blue lavender' },
  { key: 'uiFont', label: 'Menu font', section: 'appearance', own: true, group: 'fonts', keywords: 'typeface interface mono monospace geist plex google sans serif' },
  { key: 'noteFont', label: 'Font for notes', section: 'appearance', own: true, group: 'fonts', keywords: 'typeface page mono monospace geist plex google sans serif' },
  { key: 'style', label: 'Button style', section: 'appearance', own: true, group: 'shape', keywords: 'buttons shapes friendly tactile neutral quiet keys cards' },
  { key: 'characters', label: 'Characters', section: 'appearance', own: true, group: 'shape', keywords: 'buddies avatars faces little shapes friendly' },
  { key: 'gradient', label: 'Gradient', section: 'appearance', own: true, group: 'colour', keywords: 'background glow' },
  { key: 'colorOn', label: 'Tint: background, accent or both', section: 'appearance', own: true, group: 'colour', keywords: 'tinted accent buttons color colour background surfaces' },
  { key: 'sidebar', label: 'Sidebar style', section: 'appearance', keywords: 'floating connected' },
  { key: 'corners', label: 'Corners', section: 'appearance', own: true, group: 'shape', keywords: 'radius rounded sharp round' },
  { key: 'pageFont', label: 'Font for notes', section: 'appearance', own: false, keywords: 'page serif sans typeface' },
  { key: 'textSize', label: 'Text size', section: 'appearance', keywords: 'bigger smaller large larger small zoom scale accessibility readable' },
  { key: 'texture', label: 'Texture', section: 'appearance', own: true, group: 'texture', keywords: 'page grain noise paper laid dots grid squared squares lines shapes memphis pattern background' },
  { key: 'textureStrength', label: 'Texture strength', section: 'appearance', own: true, group: 'texture', keywords: 'stronger softer subtle opacity grain paper' },
  { key: 'typing', label: 'What you can type in a note', section: 'editor', keywords: 'slash command mention link tag emoji smiley insert block' },
  { key: 'arrows', label: 'Typed arrows', section: 'editor', keywords: 'replace autocorrect typography symbols' },
  { key: 'spelling', label: 'Check spelling', section: 'editor', keywords: 'spellcheck red underline autocorrect language' },
  { key: 'dateFormat', label: 'Date format', section: 'editor', keywords: 'day month year iso american german european region today calendar' },
  { key: 'clock', label: 'Time format', section: 'editor', keywords: 'clock 24 12 hours am pm now timestamp' },
  { key: 'journalTemplate', label: "Template for today's journal", section: 'editor', keywords: 'daily diary note start from' },
  { key: 'contrast', label: 'Contrast', section: 'accessibility', keywords: 'high contrast readable' },
  { key: 'motion', label: 'Motion', section: 'accessibility', keywords: 'reduce animation' },
  { key: 'backupFile', label: 'Backup file', section: 'backup', keywords: 'export import json' },
  { key: 'autoBackup', label: 'Automatic backup to a folder', section: 'backup', keywords: 'folder device computer phone' },
  { key: 'import', label: 'Import Markdown', section: 'backup', keywords: 'obsidian notion zip md' },
  { key: 'storage', label: 'Keep data safe', section: 'backup', keywords: 'storage persist browser space' },
  { key: 'syncServer', label: 'Sync with your own server', section: 'backup', keywords: 'couchdb self-hosted devices livesync cloud' },
  { key: 'syncStatus', label: 'Sync status', section: 'backup', keywords: 'sync now disconnect' },
  { key: 'syncDevice', label: 'Name of this device', section: 'backup', keywords: 'device computer phone activity who changed' },
  { key: 'serverBackup', label: 'Daily backup on your server', section: 'backup', keywords: 'sync couchdb restore history snapshot' },
  { key: 'version', label: 'Version', section: 'about', keywords: 'release changelog' },
]
