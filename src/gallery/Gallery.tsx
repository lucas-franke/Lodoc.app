import { Monitor, Moon, Palette, Sun } from 'lucide-react'
import { useTheme } from 'next-themes'
import { PreviewTiles, Segmented, SelectMenu, SwatchPicker } from '@/components/settings/controls'
import { TexturePreview } from '@/components/settings/previews'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet'
import { chooseTheme, updateAppearance, useAppearance } from '@/hooks/useAppearance'
import { FONTS, menuFamily, RADIUS_PRESETS, STYLES, TEXT_SIZE_NAMES, TEXTURES, themeOf, TINTS, tintSwatchColor, type Appearance, type TextSize } from '@/lib/appearance'
import { cn } from '@/lib/utils'
import type { ReactNode } from 'react'
import { Boards } from './sections/Boards'
import { Cards } from './sections/Cards'
import { Foundations } from './sections/Foundations'
import { Interface } from './sections/Interface'
import { NotePage } from './sections/NotePage'

/** The page's parts and their examples, for the nav */
const NAV = [
  { id: 'foundations', title: 'Foundations', items: [['colors', 'Colours'], ['type', 'Type'], ['shapes', 'Corners and icons'], ['textures', 'Textures'], ['covers', 'Covers']] },
  { id: 'interface', title: 'Interface', items: [['buttons', 'Buttons'], ['fields', 'Fields'], ['controls', 'Controls'], ['settings', 'Settings'], ['menus', 'Menus and dialogs'], ['navigation', 'Navigation'], ['toasts', 'Messages'], ['empty', 'Empty states']] },
  { id: 'note', title: 'Note page', items: [['note-editor', 'A note'], ['scratchpad', 'Scratchpad']] },
  { id: 'cards', title: 'Cards', items: [['note-cards', 'Note cards'], ['card-views', 'Card views'], ['folder-board-cards', 'Folders and boards']] },
  { id: 'boards', title: 'Boards', items: [] },
] as const

/**
 * The components page: everything Lodoc is made of. The examples are the app's own parts on sample content in memory
 * (samples.ts): they open, close and respond like in the app, but nothing is saved. The page has no database at all
 * (vite.components.config.ts refuses to build it with one), so it can never touch anyone's notes.
 */
export function Gallery() {
  const { sidebar } = useAppearance()
  // A floating sidebar makes the top bar float, on every screen, like on the website
  const floating = sidebar === 'floating'
  return (
    // relative: the page texture (index.css) is a layer that fills its surface. Text size scales the whole page, as in
    // the app (index.css: html font-size)
    <div className="relative min-h-dvh bg-background text-foreground" data-texture-surface="">
      <header className={cn('sticky top-0 z-20', floating ? 'px-2 pt-2' : 'border-b bg-background/90 backdrop-blur')}>
        <div className={cn(floating && 'mx-auto max-w-7xl rounded-xl border bg-background/85 shadow-sm backdrop-blur')}>
          <div className="mx-auto flex h-14 max-w-7xl items-center gap-3 px-4 sm:px-6">
            {/* The name leads to the page about Lodoc, as on the website; Open app opens the app */}
            <a href="../about/" className="flex shrink-0 items-center gap-2 font-semibold">
              <img src="../favicon.svg" alt="" className="size-6" />
              Lodoc
            </a>
            {/* The narrowest phones leave out the crumb (the page's heading says it) */}
            <span className="text-muted-foreground max-[25rem]:hidden">/</span>
            <span className="truncate font-medium max-[25rem]:hidden">Components</span>
            <nav aria-label="Website" className="ml-auto flex items-center gap-1">
              <Button variant="ghost" size="sm" asChild className="max-sm:hidden">
                <a href="../docs/">Docs</a>
              </Button>
              <AppearanceSheet />
              <Button size="sm" asChild>
                <a href="../">Open app</a>
              </Button>
            </nav>
          </div>
          {/* On phones, the parts as a row of chips */}
          <nav aria-label="Parts of the page" className="flex gap-1.5 overflow-x-auto px-4 pb-2.5 lg:hidden [scrollbar-width:none]">
            {NAV.map((part) => (
              <a key={part.id} href={`#${part.id}`} className="shrink-0 rounded-full border px-3 py-1 text-sm hover:bg-accent">
                {part.title}
              </a>
            ))}
          </nav>
        </div>
      </header>

      <div className="mx-auto flex max-w-7xl gap-10 px-4 sm:px-6">
        <nav
          aria-label="On this page"
          className={cn('sticky hidden max-h-[calc(100dvh-3.5rem)] w-48 shrink-0 overflow-y-auto py-10 lg:block', floating ? 'top-16' : 'top-14')}
        >
          <ul className="space-y-5 text-sm">
            {NAV.map((part) => (
              <li key={part.id}>
                <a href={`#${part.id}`} className="font-medium hover:underline">
                  {part.title}
                </a>
                {part.items.length > 0 && (
                  <ul className="mt-2 space-y-1.5 border-l pl-3 text-muted-foreground">
                    {part.items.map(([id, title]) => (
                      <li key={id}>
                        <a href={`#${id}`} className="hover:text-foreground">
                          {title}
                        </a>
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            ))}
          </ul>
        </nav>

        <main className="min-w-0 flex-1 space-y-24 py-10 pb-32">
          <div className="page-scaled">
            <h1 className="font-page text-4xl font-bold tracking-tight max-sm:text-3xl">Components</h1>
            <p className="mt-3 max-w-prose text-muted-foreground">
              Everything Lodoc is made of, live: the colours and type, the interface, a note with every block, cards and a
              board. Try them: menus open, buttons respond, and you can type in the note and move things on the board, but
              nothing is saved and your notes are never touched. <strong className="font-medium text-foreground">Appearance</strong>{' '}
              at the top changes the look of Lodoc and its website.
            </p>
          </div>
          <Foundations />
          <Interface />
          <NotePage />
          <Cards />
          <Boards />
        </main>
      </div>
    </div>
  )
}

/** The look (light or dark, tint, page font…), kept like a change in Settings: Lodoc and its website show it too */
function AppearanceSheet() {
  const a = useAppearance()
  const { theme, setTheme } = useTheme()
  const choose =
    <K extends keyof Appearance>(key: K) =>
    (value: Appearance[K]) =>
      updateAppearance({ [key]: value } as Partial<Appearance>)
  return (
    <Sheet>
      <SheetTrigger asChild>
        <Button variant="outline" size="sm">
          <Palette aria-hidden />
          {/* Phones: the icon alone, so the header fits with Open app */}
          <span className="max-sm:sr-only">Appearance</span>
        </Button>
      </SheetTrigger>
      <SheetContent className="overflow-y-auto">
        <SheetHeader>
          <SheetTitle>Appearance</SheetTitle>
          <SheetDescription>Applies to Lodoc and its website on this device.</SheetDescription>
        </SheetHeader>
        <div className="space-y-6 px-4 pb-6">
          <SheetOption label="Theme">
            {/* Own themes are made in Settings; here they can be chosen and changed */}
            <SelectMenu label="Theme" value={themeOf(a)} onChange={chooseTheme} options={[...STYLES, ...a.ownThemes].map((t) => ({ value: t.id, name: t.name }))} />
          </SheetOption>
          <SheetOption label="Mode">
            <Segmented
              label="Color mode"
              value={(theme ?? 'system') as 'light' | 'dark' | 'system'}
              onChange={setTheme}
              options={[
                { value: 'light', name: 'Light', icon: <Sun /> },
                { value: 'dark', name: 'Dark', icon: <Moon /> },
                { value: 'system', name: 'System', icon: <Monitor /> },
              ]}
            />
          </SheetOption>
          <SheetOption label="Tint">
            <SwatchPicker
              label="Tint"
              value={a.tint}
              onChange={choose('tint')}
              options={TINTS.map((t) => ({ value: t.id, name: t.name, color: tintSwatchColor(t, 'light') }))}
            />
          </SheetOption>
          {!a.own && (
            <SheetOption label="Page font">
              <Segmented
                label="Page font"
                value={a.pageFont}
                onChange={choose('pageFont')}
                options={[
                  { value: 'sans', name: 'Sans' },
                  { value: 'serif', name: 'Serif' },
                ]}
              />
            </SheetOption>
          )}
          <SheetOption label="Text size">
            <Segmented
              label="Text size"
              value={a.textSize}
              onChange={choose('textSize')}
              options={(Object.keys(TEXT_SIZE_NAMES) as TextSize[]).map((id) => ({ value: id, name: TEXT_SIZE_NAMES[id] }))}
            />
          </SheetOption>
          <SheetOption label="Sidebar" hint="Here and on the website, the bar at the top">
            <Segmented
              label="Sidebar"
              value={a.sidebar}
              onChange={choose('sidebar')}
              options={[
                { value: 'connected', name: 'Attached' },
                { value: 'floating', name: 'Floating' },
              ]}
            />
          </SheetOption>
          {/* The other themes decide these themselves, as in Settings */}
          {a.own && (
            <>
              <SheetOption label="Menu font">
                <SelectMenu label="Menu font" value={a.uiFont} onChange={choose('uiFont')} options={FONTS.map((f) => ({ value: f.id, name: f.name, fontFamily: menuFamily(f.id) }))} />
              </SheetOption>
              <SheetOption label="Font for notes">
                <SelectMenu
                  label="Font for notes"
                  value={a.noteFont}
                  onChange={choose('noteFont')}
                  options={[{ value: 'menus', name: 'Same as menus' }, ...FONTS.map((f) => ({ value: f.id, name: f.name, fontFamily: f.family }))]}
                />
              </SheetOption>
              <SheetOption label="Buttons and shapes">
                <Segmented label="Buttons and shapes" value={a.style} onChange={choose('style')} options={STYLES.map((s) => ({ value: s.id, name: s.name }))} />
              </SheetOption>
              <SheetOption label="Characters">
                <Segmented
                  label="Characters"
                  value={a.characters ? 'on' : 'off'}
                  onChange={(v) => updateAppearance({ characters: v === 'on' })}
                  options={[
                    { value: 'on', name: 'On' },
                    { value: 'off', name: 'Off' },
                  ]}
                />
              </SheetOption>
              <SheetOption label="Corners">
                <Segmented label="Corners" value={a.corners} onChange={choose('corners')} options={RADIUS_PRESETS.map((r) => ({ value: r.id, name: r.name }))} />
              </SheetOption>
              <SheetOption label="Texture">
                <PreviewTiles
                  label="Texture"
                  value={a.texture}
                  onChange={choose('texture')}
                  options={TEXTURES.map((t) => ({ value: t.id, name: t.name, preview: <TexturePreview texture={t.id} /> }))}
                  columns={2}
                />
              </SheetOption>
            </>
          )}
        </div>
      </SheetContent>
    </Sheet>
  )
}

/** An option in the sheet: its name (and a hint) above its control */
function SheetOption({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="space-y-2">
      <div className="space-y-0.5">
        <div className="text-sm font-medium">{label}</div>
        {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      </div>
      {children}
    </div>
  )
}
