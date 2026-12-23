import { Blend, Copy, Ellipsis, Link, Monitor, Moon, MousePointerClick, PaintBucket, Palette, Pencil, Share, Shapes, Sun, Trash2, Type, Waves, type LucideIcon } from 'lucide-react'
import { useTheme } from 'next-themes'
import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import {
  PreviewTiles,
  Segmented,
  SelectMenu,
  SettingRow,
  SettingsPanel,
  StrengthSlider,
  SwatchPicker,
  SwitchRow,
} from '@/components/settings/controls'
import { FontSample, SidebarGlyph, StylePreview, TexturePreview, ThemeCard } from '@/components/settings/previews'
import { showOwnGroup, useOwnGroup } from '@/components/settings/own-group'
import { canShare, useLookEditing } from '@/components/settings/useLookEditing'
import { RenameInput } from '@/components/sidebar/RenameInput'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { useRootData } from '@/hooks/useRootData'
import { useWideScreen } from '@/hooks/useWideScreen'
import {
  FONTS,
  menuFamily,
  ownThemeOf,
  RADIUS_PRESETS,
  STYLES,
  styleOf,
  TEXT_SIZE_NAMES,
  TEXT_SIZES,
  TEXTURES,
  themeOf,
  TINTS,
  tintSwatchColor,
  withTheme,
  type TextSize,
  type OwnTheme,
} from '@/lib/appearance'
import { TINT_FACES } from '@/lib/buddies'
import { holdKeyboard, isTouchScreen } from '@/lib/keyboard'
import { showLaidPaper } from '@/lib/paper-texture'
import type { OwnGroup } from '@/lib/settings-index'

/**
 * Settings › Appearance: the whole look in one place. Theme comes first: three ready-made ones and under them the ones
 * people made, with light or dark for any of them and the tint for the ready-made ones. Only an own theme opens the panel
 * that takes it apart (colour, shape, fonts and texture, one group at a time), so with the others there is little to decide. Text (its
 * size, for all of Lodoc, and the font of notes) and Layout (the sidebar) are the same in every theme. Each setting is one row with
 * its control beside it, without a description where the name and the control say enough; a row another setting
 * decides is greyed and says why. The themes and textures have pictures; every change
 * shows at once in Settings itself, and on a computer in the page around the window.
 */
export function AppearanceSettings() {
  const editing = useLookEditing()
  const { a, mode, setMode, choose, pickTheme, newTheme, resetFor, resetAllAction } = editing
  const wide = useWideScreen()
  const theme = themeOf(a)
  const own = ownThemeOf(a)
  // Laid paper on the cards of own themes is drawn by a shader, just after the page has appeared, so the work doesn't
  // hold up showing it. An own theme's panel has a tile of it, so it draws it too
  const papers = !!own || a.ownThemes.some((t) => t.texture === 'laid')
  useEffect(() => {
    if (!papers) return
    const id = window.setTimeout(showLaidPaper, 150)
    return () => window.clearTimeout(id)
  }, [papers])

  return (
    <div className="space-y-8">
      <SettingsPanel title="Theme" onReset={resetFor('theme')}>
        <SettingRow setting="theme" stacked>
          <PreviewTiles
            label="Theme"
            value={theme}
            onChange={pickTheme}
            // The current look for the chosen one, the others as choosing them would make it
            options={STYLES.map((s) => ({ value: s.id as string, name: s.name, hint: s.hint, preview: <StylePreview look={s.id === theme ? a : withTheme(a, s.id)} /> }))}
          />
        </SettingRow>
        <SettingRow label="Your themes" setting="ownThemes" stacked>
          <PreviewTiles
            label="Your themes"
            value={theme}
            onChange={pickTheme}
            options={a.ownThemes.map((t) => ({ value: t.id, name: t.name, preview: <ThemeCard theme={t} /> }))}
            columns={4}
            onAdd={newTheme}
            addLabel="New theme"
            addHint={a.ownThemes.length ? undefined : 'Mix your own'}
          />
        </SettingRow>
        <SettingRow label="Mode" setting="mode">
          <Segmented
            label="Color mode"
            value={(mode ?? 'system') as 'light' | 'dark' | 'system'}
            onChange={setMode}
            options={[
              { value: 'system', name: 'System', ariaLabel: 'Follow system', icon: <Monitor /> },
              { value: 'light', name: 'Light', ariaLabel: 'Light mode', icon: <Sun /> },
              { value: 'dark', name: 'Dark', ariaLabel: 'Dark mode', icon: <Moon /> },
            ]}
          />
        </SettingRow>
        {/* An own theme has it in its panel, beside Colour on */}
        {!own && <TintRow editing={editing} />}
      </SettingsPanel>

      {own && <OwnThemePanel key={own.id} theme={own} editing={editing} />}

      <SettingsPanel title="Text" onReset={resetFor('text')}>
        <SettingRow label="Size" setting="textSize">
          <Segmented
            label="Text size"
            value={a.textSize}
            onChange={choose('textSize')}
            options={(Object.keys(TEXT_SIZES) as TextSize[]).map((id) => ({
              value: id,
              name: TEXT_SIZE_NAMES[id],
              ariaLabel: TEXT_SIZE_NAMES[id],
            }))}
          />
        </SettingRow>
        {/* An own theme has a font for notes of its own, in its panel */}
        {!own && (
          <SettingRow label="Font for notes" setting="pageFont">
            <Segmented
              label="Page font"
              value={a.pageFont}
              onChange={choose('pageFont')}
              options={[
                { value: 'sans', name: 'Sans serif', icon: <FontSample font="sans" /> },
                { value: 'serif', name: 'Serif', icon: <FontSample font="serif" /> },
              ]}
            />
          </SettingRow>
        )}
      </SettingsPanel>

      {/* Desktop only: on a phone the sidebar lies over the page, and a floating one would only take room */}
      {wide && (
        <SettingsPanel title="Layout" onReset={resetFor('layout')}>
          <SettingRow label="Sidebar" setting="sidebar">
            <Segmented
              label="Sidebar style"
              value={a.sidebar}
              onChange={choose('sidebar')}
              options={[
                { value: 'connected', name: 'Connected', icon: <SidebarGlyph floating={false} /> },
                { value: 'floating', name: 'Floating', icon: <SidebarGlyph floating /> },
              ]}
            />
          </SettingRow>
        </SettingsPanel>
      )}
      {/* At the end: the one that changes everything above, with its Undo beside it */}
      <div className="flex flex-wrap items-center gap-x-1 gap-y-1.5 border-t pt-5">{resetAllAction}</div>
    </div>
  )
}

/**
 * The tint: under the ready-made themes, or first in an own theme's panel, beside Colour on. With the name of the chosen
 * one, as the swatches have none. With the characters on, the chosen one has a face, on its light colour in dark mode
 * too, so the face shows
 */
function TintRow({ editing: { a, choose } }: { editing: ReturnType<typeof useLookEditing> }) {
  const { resolvedTheme } = useTheme()
  const tint = TINTS.find((t) => t.id === a.tint) ?? TINTS[0]
  return (
    <SettingRow label="Tint" hint={tint.name} setting="tint">
      <SwatchPicker
        label="Tint"
        value={a.tint}
        onChange={choose('tint')}
        options={TINTS.map((t) => ({
          value: t.id,
          name: t.name,
          color: tintSwatchColor(t, resolvedTheme === 'dark' && !(a.characters && t.id === a.tint) ? 'dark' : 'light'),
          face: a.characters ? TINT_FACES[t.id] : undefined,
        }))}
      />
    </SettingRow>
  )
}

const OWN_GROUPS: { id: OwnGroup; name: string; icon: LucideIcon }[] = [
  { id: 'colour', name: 'Colour', icon: Palette },
  { id: 'shape', name: 'Shape', icon: Shapes },
  { id: 'fonts', name: 'Fonts', icon: Type },
  { id: 'texture', name: 'Texture', icon: Waves },
]

/**
 * The groups as folder tabs along the top of the panel: a shaded strip across its whole width, and the open tab in the
 * panel's own colour, joined to the settings under it. So they are seen first, and don't look like a setting themselves
 */
function GroupTabs({ value }: { value: OwnGroup }) {
  const list = useRef<HTMLDivElement>(null)
  const onKeyDown = (e: KeyboardEvent) => {
    const index = OWN_GROUPS.findIndex((g) => g.id === value)
    const last = OWN_GROUPS.length - 1
    const next = { ArrowRight: index === last ? 0 : index + 1, ArrowLeft: index === 0 ? last : index - 1, Home: 0, End: last }[e.key]
    if (next === undefined) return
    e.preventDefault()
    showOwnGroup(OWN_GROUPS[next].id)
    list.current?.querySelectorAll<HTMLElement>('[role=tab]')[next]?.focus()
  }
  return (
    <div ref={list} role="tablist" aria-label="Parts of the theme" onKeyDown={onKeyDown} className="grid grid-cols-4 gap-1 bg-muted px-2 pt-2 roomy:px-3 roomy:pt-2.5">
      {OWN_GROUPS.map((g) => (
        <button
          key={g.id}
          type="button"
          role="tab"
          id={`own-tab-${g.id}`}
          aria-selected={g.id === value}
          aria-controls="own-group"
          tabIndex={g.id === value ? 0 : -1}
          onClick={() => showOwnGroup(g.id)}
          // The open one covers the strip's line under it (-mb-px)
          className="group/tab relative -mb-px flex h-11 min-w-0 items-center justify-center gap-2 rounded-t-lg border border-b-0 border-transparent px-1 text-sm text-foreground/80 outline-none transition-colors hover:bg-foreground/6 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset aria-selected:border-border aria-selected:bg-card aria-selected:font-semibold aria-selected:text-foreground roomy:text-[0.9375rem]"
        >
          <g.icon aria-hidden className="hidden size-4 shrink-0 opacity-80 group-aria-selected/tab:opacity-100 branded:group-aria-selected/tab:text-brand sm:block" />
          <span className="truncate">{g.name}</span>
        </button>
      ))}
    </div>
  )
}

/** The own theme in use, group by group: everything a ready-made one decides for you, and Randomize for a surprise */
function OwnThemePanel({ theme, editing }: { theme: OwnTheme; editing: ReturnType<typeof useLookEditing> }) {
  const { a, change, choose, rename, duplicate, share, remove, resetFor, randomizeAction } = editing
  const [renaming, setRenaming] = useState(false)
  // Rename starts once the menu has closed: until then it holds the focus, and the name's field would lose it at once
  const renameNext = useRef(false)
  // High contrast leaves the gradient out (lib/appearance.ts), so its switch would do nothing then: it says so
  const high = useRootData('contrast') === 'high'
  const style = styleOf(a.style)
  const group = useOwnGroup()

  return (
    <SettingsPanel
      title={theme.name}
      titleEditor={
        renaming && (
          <RenameInput
            initial={theme.name}
            onDone={(name) => {
              setRenaming(false)
              if (name !== null && name !== theme.name) rename(name)
            }}
          />
        )
      }
      onReset={resetFor('own')}
      actions={
        <>
          {randomizeAction}
          {/* On touch the menu doesn't trap the focus, so the keyboard can open during the tap (holdKeyboard) */}
          <DropdownMenu modal={!isTouchScreen()}>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon-xs" aria-label={`More for ${theme.name}`} className="order-last">
                <Ellipsis />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align="end"
              className="w-44"
              onCloseAutoFocus={(e) => {
                if (!renameNext.current) return
                e.preventDefault()
                renameNext.current = false
                setRenaming(true)
              }}
            >
              <DropdownMenuItem
                onSelect={() => {
                  holdKeyboard()
                  renameNext.current = true
                }}
              >
                <Pencil /> Rename
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={duplicate}>
                <Copy /> Duplicate
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => void share()}>
                {canShare() ? (
                  <>
                    <Share /> Share…
                  </>
                ) : (
                  <>
                    <Link /> Copy link
                  </>
                )}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="destructive" onSelect={remove}>
                <Trash2 /> Delete
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </>
      }
    >
      <GroupTabs value={group} />
      <div role="tabpanel" id="own-group" aria-labelledby={`own-tab-${group}`} data-own-group={group} className="divide-y">
        {group === 'colour' && (
          <>
            <TintRow editing={editing} />
            {/* Only with a tint: Grey has no colour to show */}
            {a.tint !== 'neutral' && (
              <SettingRow label="Colour on" setting="colorOn">
                <Segmented
                  label="Where the tint shows"
                  value={a.colorOn}
                  onChange={choose('colorOn')}
                  options={[
                    { value: 'background', name: 'Background', icon: <PaintBucket /> },
                    { value: 'accent', name: 'Accent', icon: <MousePointerClick /> },
                    { value: 'both', name: 'Both', icon: <Blend /> },
                  ]}
                />
              </SettingRow>
            )}
            <SwitchRow
              id="ap-gradient"
              setting="gradient"
              label="Gradient"
              disabledReason={!style.gradient ? `${style.name} buttons need a flat surface for their shadows` : high ? 'Off while high contrast is on' : undefined}
              checked={a.gradient}
              onChange={(gradient) => change({ gradient })}
            />
          </>
        )}
        {group === 'shape' && (
          <>
            <SettingRow label="Button style" setting="style">
              <Segmented
                label="Button style"
                value={a.style}
                onChange={choose('style')}
                options={STYLES.map((s) => ({ value: s.id, name: s.name }))}
              />
            </SettingRow>
            <SettingRow label="Corners" setting="corners">
              <Segmented
                label="Corner style"
                value={a.corners}
                onChange={choose('corners')}
                options={RADIUS_PRESETS.map((p) => ({ value: p.id, name: p.name, icon: <CornerSample id={p.id} px={p.px} /> }))}
              />
            </SettingRow>
            <SwitchRow
              id="ap-characters"
              setting="characters"
              label="Characters"
              hint="Little shapes with faces, on the Overview and in empty places"
              checked={a.characters}
              onChange={(characters) => change({ characters })}
            />
          </>
        )}
        {group === 'fonts' && (
          <>
            <SettingRow label="Menu font" setting="uiFont">
              <SelectMenu label="Menu font" value={a.uiFont} onChange={choose('uiFont')} options={FONTS.map((f) => ({ value: f.id, name: f.name, fontFamily: menuFamily(f.id) }))} />
            </SettingRow>
            <SettingRow label="Font for notes" setting="noteFont">
              <SelectMenu
                label="Font for notes"
                value={a.noteFont}
                onChange={choose('noteFont')}
                options={[{ value: 'menus', name: 'Same as menus', fontFamily: undefined }, ...FONTS.map((f) => ({ value: f.id, name: f.name, fontFamily: f.family }))]}
              />
            </SettingRow>
          </>
        )}
        {group === 'texture' && (
          <>
            <SettingRow label="Texture" setting="texture" stacked>
              <PreviewTiles
                label="Texture"
                value={a.texture}
                onChange={choose('texture')}
                options={TEXTURES.map((t) => ({ value: t.id, name: t.name, preview: <TexturePreview texture={t.id} /> }))}
                columns={3}
              />
            </SettingRow>
            {a.texture !== 'none' && (
              <SettingRow label="Texture strength" setting="textureStrength" stacked>
                <StrengthSlider label="Texture strength" value={a.textureStrength} onChange={(textureStrength) => change({ textureStrength })} />
              </SettingRow>
            )}
          </>
        )}
      </div>
    </SettingsPanel>
  )
}

function CornerSample({ id, px }: { id: string; px: number }) {
  return <span data-corner-sample={id} className="block size-3.5 border-t-2 border-l-2 border-current" style={{ borderTopLeftRadius: `calc(${Math.round(px * 0.7)}px * var(--corner-scale, 1))` }} />
}
