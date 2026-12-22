import { Maximize2, Minimize2, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { loadedSettings, loadSettings } from '@/components/settings/load-settings'
import { Tip } from '@/components/Tip'
import { Button } from '@/components/ui/button'
import { Dialog, DialogClose, DialogContent } from '@/components/ui/dialog'
import { closeSettings, type SettingsTab } from '@/hooks/useRoute'
import { useWideScreen } from '@/hooks/useWideScreen'
import { cn } from '@/lib/utils'

const LARGE_KEY = 'localnotes:settingsLarge'

/** Whether the window is enlarged to nearly the whole screen; remembered in this browser */
function useLarge() {
  const [large, setLarge] = useState(() => {
    try {
      return localStorage.getItem(LARGE_KEY) === '1'
    } catch {
      return false
    }
  })
  const toggle = () => {
    setLarge(!large)
    try {
      localStorage.setItem(LARGE_KEY, large ? '0' : '1')
    } catch {
      // Not remembered, but still works for this visit
    }
  }
  return [large, toggle] as const
}

/**
 * Settings (#/settings/<section>), over the page it was opened from, which stays as it is underneath: a window on a
 * computer, which can be enlarged until just an edge of the page shows, and the whole screen on a phone. Its chunk is usually there already (fetched when the app is idle, or on the
 * way in), and the component is kept in state rather than rendered through lazy/Suspense: Suspense holds back newly
 * shown content for about 300 ms, which made opening it feel slow even with the chunk loaded.
 */
export function SettingsDialog({ tab }: { tab: SettingsTab | null }) {
  const [View, setView] = useState(loadedSettings)
  const open = tab !== null
  useEffect(() => {
    if (open && !View) void loadSettings().then((v) => setView(() => v))
  }, [open, View])
  // The section stays while the window fades out
  const [shown, setShown] = useState<SettingsTab>(tab ?? 'index')
  if (tab !== null && tab !== shown) setShown(tab)
  const wide = useWideScreen()
  const [large, toggleLarge] = useLarge()
  const content = useRef<HTMLDivElement>(null)

  return (
    <Dialog open={open && !!View} onOpenChange={(o) => !o && closeSettings()}>
      <DialogContent
        ref={content}
        tabIndex={-1}
        aria-describedby={undefined}
        data-settings-window
        showCloseButton={false}
        // A light dim without blur, so the page behind shows each change too
        overlayClassName="bg-black/20 supports-backdrop-filter:backdrop-blur-none dark:bg-black/40"
        // The window itself, not its first link: nothing looks chosen by the keyboard before it is used
        onOpenAutoFocus={(e) => {
          e.preventDefault()
          content.current?.focus({ preventScroll: true })
        }}
        // A message's Undo belongs to what was just done in here
        onInteractOutside={(e) => {
          if ((e.target as Element | null)?.closest('[data-notifications]')) e.preventDefault()
        }}
        className={cn(
          // Clip, not hidden: scrolling to a row must never move the window's own bar out of sight
          'block overflow-clip bg-background p-0 text-foreground',
          // Below lg there is no room for two sizes: nearly the whole screen, and no button to change it
          wide
            ? cn(
                'h-[min(46rem,calc(100dvh-3rem))] max-w-[calc(100vw-3rem)] sm:max-w-[calc(100vw-3rem)]',
                large ? 'lg:h-[calc(100dvh-4rem)] lg:max-w-[calc(100vw-4rem)]' : 'lg:h-[min(46rem,calc(100dvh-6rem))] lg:max-w-[min(68rem,calc(100vw-8rem))]',
              )
            : 'inset-0 h-dvh max-w-none translate-x-0 translate-y-0 rounded-none ring-0 safe-area-padding sm:max-w-none',
        )}
      >
        {View && <View tab={shown} />}
        {wide && (
          <Tip label={large ? 'Make smaller' : 'Enlarge'}>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={large ? 'Make smaller' : 'Enlarge'}
              className="absolute top-3 right-13 z-20 max-lg:hidden"
              onClick={toggleLarge}
            >
              {large ? <Minimize2 /> : <Maximize2 />}
            </Button>
          </Tip>
        )}
        <DialogClose asChild>
          <Button variant="ghost" size="icon-sm" aria-label="Close settings" className={cn('absolute z-20', wide ? 'top-3 right-3' : 'top-[calc(env(safe-area-inset-top)+0.375rem)] right-2 size-9')}>
            <X />
          </Button>
        </DialogClose>
      </DialogContent>
    </Dialog>
  )
}
