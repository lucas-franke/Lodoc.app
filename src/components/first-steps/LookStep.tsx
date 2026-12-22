import { ChevronRight, Monitor, Moon, Sun } from 'lucide-react'
import { PreviewTiles, Segmented } from '@/components/settings/controls'
import { StylePreview } from '@/components/settings/previews'
import { useLookEditing } from '@/components/settings/useLookEditing'
import { Button } from '@/components/ui/button'
import { openSettings } from '@/hooks/useRoute'
import { STYLES } from '@/lib/appearance-options'
import { themeOf, withTheme } from '@/lib/appearance'
import { markStep } from '@/lib/first-steps'

/**
 * The "Pick your look" step: the three themes and light or dark, right here, taking effect at once (the same choices
 * as Settings › Appearance, which has the rest). Choosing ticks the step off; so does keeping the look as it is.
 */
export function LookStep() {
  const { a, mode, setMode, pickTheme } = useLookEditing()
  return (
    <div className="space-y-3" data-look-step>
      <PreviewTiles
        label="Theme"
        // None of the three while an own theme is on
        value={themeOf(a)}
        onChange={(theme) => {
          pickTheme(theme)
          markStep('look')
        }}
        options={STYLES.map((s) => ({
          value: s.id as string,
          name: s.name,
          hint: s.hint,
          preview: <StylePreview look={s.id === themeOf(a) ? a : withTheme(a, s.id)} />,
        }))}
        columns={3}
      />
      <p className="text-xs text-muted-foreground">
        <span className="hidden characters:inline">Friendly has us, the little shapes. In Tactile and Neutral we take a rest. </span>
        <span className="characters:hidden">Friendly brings back the little shapes with faces. </span>
        Every theme keeps your notes as they are.
      </p>
      <Segmented
        className="sm:w-80"
        label="Color mode"
        value={(mode ?? 'system') as 'light' | 'dark' | 'system'}
        onChange={(next) => {
          setMode(next)
          markStep('look')
        }}
        options={[
          { value: 'system', name: 'System', ariaLabel: 'Follow system', icon: <Monitor /> },
          { value: 'light', name: 'Light', ariaLabel: 'Light mode', icon: <Sun /> },
          { value: 'dark', name: 'Dark', ariaLabel: 'Dark mode', icon: <Moon /> },
        ]}
      />
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" onClick={() => markStep('look')}>
          Keep this look
        </Button>
        <Button size="sm" variant="ghost" onClick={() => openSettings('appearance')}>
          Tints, fonts and more <ChevronRight />
        </Button>
      </div>
    </div>
  )
}
