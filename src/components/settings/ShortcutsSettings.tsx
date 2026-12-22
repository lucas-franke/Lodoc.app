import { SettingsPanel } from '@/components/settings/controls'
import { ShortcutList } from '@/components/ShortcutsDialog'
import { SHORTCUT_GROUPS } from '@/lib/shortcuts'

/** Settings › Keyboard shortcuts: the same list as "?" shows, one panel per group */
export function ShortcutsSettings() {
  return (
    <div className="space-y-8">
      {SHORTCUT_GROUPS.map((g) => (
        <SettingsPanel key={g.title} title={g.title}>
          <ShortcutList items={g.items} className="space-y-0 divide-y" rowClassName="px-4 py-2.5 roomy:px-5 roomy:py-3" />
        </SettingsPanel>
      ))}
      <p className="px-1 text-xs text-muted-foreground roomy:text-[0.8125rem]">
        Press <kbd className="rounded border bg-muted px-1 font-sans">?</kbd> anywhere in Lodoc to see them without leaving the page.
      </p>
    </div>
  )
}
