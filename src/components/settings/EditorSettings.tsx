import { useState } from 'react'
import { Segmented, SelectMenu, SettingRow, SettingsPanel, SwitchRow } from '@/components/settings/controls'
import { ShortcutList } from '@/components/ShortcutsDialog'
import { useNotes } from '@/db/lists'
import { noteTitle, setJournalTemplate } from '@/db/notes'
import { DATE_FORMATS, DEFAULT_EDITOR_SETTINGS, updateEditorSettings, useEditorSettings, type DateFormat, type EditorSettings as Settings } from '@/lib/editor-settings'
import { formatDate, formatTime } from '@/lib/format'
import { isTouchScreen, shortcutLabel } from '@/lib/keyboard'
import { isTemplate, templateName } from '@/lib/templates'

/** The characters that open a menu while writing */
const MENUS: [keys: string[], what: string][] = [
  [['/'], 'Add a block, the date or one of your templates'],
  [['@'], 'Link a note, or start a new one'],
  [['#'], 'Tag the note'],
  [[':'], 'Find an emoji, like :smile'],
]

/** Which of two formats with the same digits it is */
const ORDER: Partial<Record<DateFormat, string>> = { 'DD/MM/YYYY': 'day first', 'MM/DD/YYYY': 'month first' }
/** An evening, as only the hours after noon tell the two clocks apart */
const EVENING = new Date(2026, 0, 1, 18, 45)
const LODOC_JOURNAL = 'lodoc'

/**
 * Settings › Editor: how writing works, and along the way what there is to know about it: the characters that open a
 * menu stand first, like on the shortcuts page, and the other panels say where their settings show.
 */
export function EditorSettings() {
  const settings = useEditorSettings()
  const reset = (...keys: (keyof Settings)[]) =>
    keys.some((k) => settings[k] !== DEFAULT_EDITOR_SETTINGS[k])
      ? () => updateEditorSettings(Object.fromEntries(keys.map((k) => [k, DEFAULT_EDITOR_SETTINGS[k]])))
      : undefined
  const [today] = useState(Date.now)

  return (
    <div className="space-y-8">
      <SettingsPanel title="While you write" onReset={reset('arrows', 'spelling')}>
        <div data-setting="typing" className="scroll-mt-24 transition-colors data-[found=true]:bg-accent">
          <ShortcutList items={MENUS} className="space-y-0 divide-y" rowClassName="px-4 py-2.5 roomy:px-5 roomy:py-3" />
        </div>
        <SwitchRow
          id="ed-arrows"
          setting="arrows"
          label="Typed arrows"
          hint="-> becomes →, and => becomes ⇒. Backspace right after brings back what you typed."
          checked={settings.arrows}
          onChange={(arrows) => updateEditorSettings({ arrows })}
        />
        <SwitchRow
          id="ed-spelling"
          setting="spelling"
          label="Check spelling"
          hint="Your browser underlines words it doesn't know, in notes and on boards"
          checked={settings.spelling}
          onChange={(spelling) => updateEditorSettings({ spelling })}
        />
      </SettingsPanel>

      <SettingsPanel title="Date and time" hint="Type /today or /now to put them in a note. Dates already in your notes stay as they are." onReset={reset('dateFormat', 'clock')}>
        <SettingRow label="Date" setting="dateFormat">
          <SelectMenu
            label="Date format"
            value={settings.dateFormat}
            onChange={(dateFormat) => updateEditorSettings({ dateFormat })}
            options={DATE_FORMATS.map((f) => ({ value: f, name: formatDate(today, f) + (ORDER[f] ? ` (${ORDER[f]})` : '') }))}
          />
        </SettingRow>
        <SettingRow label="Time" setting="clock">
          <Segmented
            label="Time format"
            value={settings.clock}
            onChange={(clock) => updateEditorSettings({ clock })}
            options={[
              { value: '24', name: formatTime(EVENING, '24'), ariaLabel: '24 hours' },
              { value: '12', name: formatTime(EVENING, '12'), ariaLabel: '12 hours, with AM and PM' },
            ]}
          />
        </SettingRow>
      </SettingsPanel>

      <JournalPanel />
    </div>
  )
}

/** One note a day: what it starts from. The choice is kept with the template, so it is the same on all synced devices */
function JournalPanel() {
  const templates = (useNotes() ?? []).filter(isTemplate).sort((a, b) => noteTitle(a).localeCompare(noteTitle(b)))
  const chosen = templates.find((n) => n.journalTemplate !== undefined)?.id ?? LODOC_JOURNAL
  return (
    <SettingsPanel title="Today's journal" hint={`A note for each day, opened from the Overview${isTouchScreen() ? '' : ` or with ${shortcutLabel('Ctrl Alt J')}`}`}>
      <SettingRow
        label="Starts from"
        hint={templates.length ? 'Used the next time a new day is started' : 'To start from a note of your own, choose Use as template in its menu. It is then offered here.'}
        setting="journalTemplate"
      >
        <SelectMenu
          label="Today's journal starts from"
          value={chosen}
          onChange={(id) => id !== chosen && void (id === LODOC_JOURNAL ? setJournalTemplate(chosen, false) : setJournalTemplate(id, true))}
          options={[{ value: LODOC_JOURNAL, name: "Lodoc's daily journal" }, ...templates.map((n) => ({ value: n.id, name: templateName(n) }))]}
        />
      </SettingRow>
    </SettingsPanel>
  )
}
