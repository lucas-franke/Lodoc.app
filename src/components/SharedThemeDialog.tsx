import { ThemeCard } from '@/components/settings/previews'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { getAppearance, replaceAppearance } from '@/hooks/useAppearance'
import { leaveSharedTheme, settingsHash } from '@/hooks/useRoute'
import { addTheme, fontOf } from '@/lib/appearance'
import { decodeTheme } from '@/lib/theme-link'

/**
 * A theme someone shared as a link (#/theme/<code>): its name and a sample first, and nothing changes until it is
 * added. Adding puts it among the own themes and uses it, in Settings, where it can be changed or deleted again.
 */
export default function SharedThemeDialog({ code }: { code: string }) {
  const theme = decodeTheme(code)
  const add = () => {
    if (!theme) return
    replaceAppearance(addTheme(getAppearance(), theme.values, theme.name))
    leaveSharedTheme(settingsHash('appearance'))
  }
  return (
    <Dialog open onOpenChange={(open) => !open && leaveSharedTheme()}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>{theme ? 'A theme for you' : "This theme link doesn't work"}</DialogTitle>
          <DialogDescription>
            {theme
              ? 'Someone shared this look with you. Your notes and your other settings stay as they are.'
              : 'It may have been cut off on the way, or it comes from a newer Lodoc. Ask for the link once more.'}
          </DialogDescription>
        </DialogHeader>
        {theme && (
          <figure className="overflow-hidden rounded-[calc(var(--radius)+0.125rem)] border border-control-border">
            <div aria-hidden className="relative h-28 border-b">
              <ThemeCard theme={theme.values} />
            </div>
            <figcaption className="px-3 py-2">
              <span className="block truncate text-sm font-medium">{theme.name}</span>
              <span className="block text-xs text-muted-foreground">{fontOf(theme.values.uiFont).name}</span>
            </figcaption>
          </figure>
        )}
        <DialogFooter>
          <Button variant={theme ? 'outline' : 'default'} onClick={() => leaveSharedTheme()}>
            {theme ? 'Not now' : 'Close'}
          </Button>
          {theme && <Button onClick={add}>Add to my themes</Button>}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
