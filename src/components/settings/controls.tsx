import { Check, ChevronDown, Lock, Plus } from 'lucide-react'
import { Fragment, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Label } from '@/components/ui/label'
import { Slider } from '@/components/ui/slider'
import { Switch } from '@/components/ui/switch'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { TEXTURE_STRENGTH_DEFAULT } from '@/lib/appearance'
import { FACE_BOX, faceMarkup, type BuddyFace } from '@/lib/buddies'
import { cn } from '@/lib/utils'

// The building blocks of Settings. A section is a few panels; a panel is a card of rows, each row a setting with its
// name (and a hint) on the left and its control on the right, or under it where the control needs the width
// (picture tiles, sliders). Choices come in a few kinds: a segmented control for a few short words (most of them),
// tiles with a small picture only where words can't say it (the themes, the paper textures), color swatches, and a list that opens for many names (the fonts). The chosen option is always filled in the text
// color, or the brand colour where there is one (branded:, tokens.css), and carries a check or a filled segment, so it shows without relying on color. Every control has an outline
// of at least 3:1 against the panel (--control-border, WCAG 1.4.11). roomy: is their larger size in the window on a wide screen (index.css).

/** A card of settings rows, with an optional title (and Reset) above it */
export function SettingsPanel({
  title,
  titleEditor,
  hint,
  onReset,
  actions,
  children,
  className,
}: {
  title?: string
  /** In place of the title while it is being renamed */
  titleEditor?: ReactNode
  hint?: ReactNode
  /** Small buttons beside Reset */
  actions?: ReactNode
  /** Shown only when the panel's settings differ from the defaults */
  onReset?: () => void
  children: ReactNode
  className?: string
}) {
  return (
    <section aria-label={title} className={cn('space-y-2.5', className)}>
      {title && (
        <div className="flex min-h-7 items-end justify-between gap-2 px-1">
          <div className="flex min-w-0 flex-1 flex-col">
            {titleEditor || <h2 className="settings-panel-title truncate text-sm font-semibold roomy:text-base">{title}</h2>}
            {hint && <p className="text-xs text-muted-foreground roomy:text-[0.8125rem]">{hint}</p>}
          </div>
          {(onReset || actions) && (
            <div className="flex shrink-0 items-center gap-1">
              {actions}
              {onReset && (
                <Button variant="ghost" size="xs" onClick={onReset} aria-label={`Reset ${title}`}>
                  Reset
                </Button>
              )}
            </div>
          )}
        </div>
      )}
      <div className="divide-y overflow-hidden rounded-[calc(var(--radius)+0.25rem)] border bg-card text-card-foreground shadow-xs">
        {children}
      </div>
    </section>
  )
}

/**
 * One setting: its name and hint, and its control beside them (or under them with `stacked`). `setting` is its key
 * in the settings index (lib/settings-index.ts): search opens Settings at the row with that key and marks it.
 */
export function SettingRow({
  label,
  hint,
  htmlFor,
  setting,
  stacked = false,
  nowrap = false,
  disabledReason,
  children,
}: {
  /** Left out where the panel's title says it already (the themes) */
  label?: ReactNode
  hint?: ReactNode
  /** Why the setting can't be changed now (the style or another setting decides it): the row steps back and says so */
  disabledReason?: ReactNode
  /** The control's id, so the name is its label (switches) */
  htmlFor?: string
  setting?: string
  stacked?: boolean
  /** The control always beside the name (a switch), however narrow the row */
  nowrap?: boolean
  children: ReactNode
}) {
  return (
    <div
      data-setting={setting}
      data-disabled={disabledReason ? true : undefined}
      className={cn(
        'scroll-mt-24 px-4 py-3.5 transition-colors data-[found=true]:bg-accent roomy:px-5 roomy:py-4',
        // A row that can't be changed now steps back: a faint grey behind it, as well as its muted name
        disabledReason && 'bg-muted/45',
        stacked
          ? 'space-y-3'
          : cn('flex items-center justify-between gap-x-6 gap-y-2.5', nowrap ? 'flex-nowrap' : 'flex-wrap'),
      )}
    >
      {label && (
        <div className={cn('min-w-0 space-y-0.5', nowrap ? 'flex-1' : 'sm:max-w-[60%]')}>
          {htmlFor ? (
            <Label htmlFor={htmlFor} className={cn('leading-normal roomy:text-[0.9375rem]', disabledReason && 'text-muted-foreground')}>
              {label}
            </Label>
          ) : (
            <div className={cn('text-sm font-medium roomy:text-[0.9375rem]', disabledReason && 'text-muted-foreground')}>{label}</div>
          )}
          {disabledReason ? (
            <p className="flex items-center gap-1 text-xs text-muted-foreground roomy:text-[0.8125rem]">
              <Lock aria-hidden className="size-3 shrink-0" />
              {disabledReason}
            </p>
          ) : (
            hint && <p className="text-xs text-muted-foreground roomy:text-[0.8125rem]">{hint}</p>
          )}
        </div>
      )}
      {children}
    </div>
  )
}

type Option<T extends string> = {
  value: T
  name: ReactNode
  ariaLabel?: string
}

/**
 * A few short options in one bar, the chosen one filled; the fill slides to a new choice (not with reduced motion,
 * which index.css turns off everywhere). The options share the width evenly, and it stays the same whichever is
 * chosen. On a phone the bar takes the full width and the icons step aside. Where the words still don't fit side by side (a narrow screen with a large text size),
 * the options become a list of radio buttons instead, one under the other, their names whole: measured from the
 * words themselves, so it holds for any text size and width.
 */
export function Segmented<T extends string>({
  label,
  value,
  onChange,
  options,
  className,
}: {
  label: string
  value: T
  onChange: (value: T) => void
  options: (Option<T> & { icon?: ReactNode })[]
  className?: string
}) {
  const index = Math.max(
    0,
    options.findIndex((o) => o.value === value),
  )
  const ref = useRef<HTMLDivElement>(null)
  const [stacked, setStacked] = useState(false)
  useLayoutEffect(() => {
    const group = ref.current
    if (!group) return
    const measure = () => {
      const items = [...group.querySelectorAll<HTMLElement>('[data-slot="toggle-group-item"]')]
      if (!items.length) return
      // The widest option as it would be in the bar, whichever way it shows now (so it can't flip back and forth):
      // its padding (px-2, from sm px-3), its icon and gap (from sm) and its words on one line
      const rem = parseFloat(getComputedStyle(document.documentElement).fontSize)
      const wide = matchMedia('(min-width: 40rem)').matches
      const widest = Math.max(
        ...items.map((item) => {
          const words = item.querySelector<HTMLElement>('[data-segment-name]')
          const icon = wide && item.querySelector('[data-segment-icon]') ? 1.375 * rem : 0
          return (wide ? 1.5 : 1) * rem + icon + (words?.scrollWidth ?? 0)
        }),
      )
      // The room is what the row around it offers, not the bar's own width: that changes with the choice made here
      // (a list takes the full width, a bar only what it needs), and measuring it made the two flip back and forth.
      // A little slack on the way back, so a size right on the edge doesn't flip either
      const row = group.parentElement ?? group
      const rowStyle = getComputedStyle(row)
      const room = row.clientWidth - parseFloat(rowStyle.paddingLeft) - parseFloat(rowStyle.paddingRight) - 4
      const needed = widest * items.length
      setStacked((was) => (was ? needed > room - 8 : needed > room))
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(group.parentElement ?? group)
    for (const words of group.querySelectorAll('[data-segment-name]')) observer.observe(words)
    return () => observer.disconnect()
  }, [options.length])
  const share = `calc((100% - 0.25rem) / ${options.length})`
  return (
    <ToggleGroup
      ref={ref}
      type="single"
      value={value}
      onValueChange={(v) => v && onChange(v as T)}
      aria-label={label}
      spacing={0}
      data-stacked={stacked || undefined}
      className={cn(
        'settings-segmented relative grid w-full',
        stacked ? 'gap-0.5' : 'rounded-lg border border-control-border bg-muted/60 p-0.5 sm:w-auto sm:min-w-64 roomy:min-w-80',
        className,
      )}
      style={{ gridTemplateColumns: stacked ? 'minmax(0, 1fr)' : `repeat(${options.length}, minmax(0, 1fr))` } as CSSProperties}
    >
      {!stacked && (
        <span
          aria-hidden
          className="settings-segment-fill absolute inset-y-0.5 left-0.5 rounded-md bg-foreground shadow-sm transition-transform duration-200 ease-out branded:bg-brand"
          style={{ width: share, transform: `translateX(${index * 100}%)` }}
        />
      )}
      {options.map((o) => (
        <ToggleGroupItem
          key={o.value}
          value={o.value}
          aria-label={o.ariaLabel}
          className={cn(
            'relative z-10 min-w-0 rounded-md! font-normal transition-colors hover:text-foreground data-[state=on]:bg-transparent [&_svg]:size-4',
            stacked
              ? 'h-10 justify-start gap-3 px-1 hover:bg-muted/60 data-[state=on]:font-medium data-[state=on]:hover:bg-muted/60'
              : 'h-8 gap-1.5 px-2 hover:bg-transparent data-[state=on]:font-medium data-[state=on]:text-background data-[state=on]:hover:text-background branded:data-[state=on]:text-primary-foreground branded:data-[state=on]:hover:text-primary-foreground sm:px-3 pointer-coarse:h-10 roomy:h-9 roomy:pointer-coarse:h-10',
          )}
        >
          {stacked && <span aria-hidden data-segment-radio className="settings-radio" />}
          {o.icon && (
            <span aria-hidden data-segment-icon className={cn('hidden shrink-0 items-center opacity-85', !stacked && 'sm:flex')}>
              {o.icon}
            </span>
          )}
          <span data-segment-name className={cn('truncate', stacked && 'text-left')}>
            {o.name}
            {/* Keeps room for the name as it is when chosen, a little bolder, so the bar doesn't grow with the choice */}
            <span aria-hidden className="invisible block h-0 font-medium">
              {o.name}
            </span>
          </span>
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  )
}

/**
 * Options as tiles, each with a small picture of what it does (a style, a paper) and its name under it, kept low so
 * a row of them doesn't take a screen. The chosen tile gets an outline in the text color and a check on its picture. How many tiles share
 * a row depends on the room the tiles have (a container query), not on the window, so they never get squeezed.
 */
export function PreviewTiles<T extends string>({
  label,
  value,
  onChange,
  options,
  columns = options.length,
  pairs = false,
  onAdd,
  addLabel,
  addHint,
  wrap,
}: {
  label: string
  value: T
  onChange: (value: T) => void
  /** `hint`: a short line under the name (the themes). `note`: a small line for now, not about what it is. `nameEditor`: a field in place of the name while it is changed */
  options: (Option<T> & { preview: ReactNode; hint?: string; note?: ReactNode; nameEditor?: ReactNode })[]
  /**
   * Tiles per row where there is room, and two in a narrow space. Only three with a line of words (the themes in First
   * steps) stay side by side there and show only their name (the line is still read out), which keeps them low on a
   * phone; where even the names don't fit they become rows
   */
  columns?: number
  /** Two by two, with their lines, until there is room for all `columns` of them in one row (the themes) */
  pairs?: boolean
  /** A last tile with a plus that adds an option: a button, not a choice */
  onAdd?: () => void
  addLabel?: string
  addHint?: string
  /** Around a tile, e.g. a menu for it */
  wrap?: (value: T, tile: ReactNode) => ReactNode
}) {
  // Side by side with their names only, in a narrow space
  const hinted = !pairs && columns > 2 && options.some((o) => o.hint)
  const narrowColumns = hinted ? columns : 2
  return (
    <div className="@container w-full">
      <ToggleGroup
        type="single"
        value={value}
        onValueChange={(v) => v && onChange(v as T)}
        aria-label={label}
        spacing={0}
        className={cn(
          'grid w-full grid-cols-(--cols-narrow) items-stretch gap-2 @md:gap-2.5 roomy:@md:gap-3.5',
          pairs ? '@min-[40rem]:grid-cols-(--cols)' : '@md:grid-cols-(--cols)',
          hinted && '@max-[14.5rem]:grid-cols-1',
        )}
        style={
          {
            '--cols': `repeat(${columns}, minmax(0, 1fr))`,
            '--cols-narrow': `repeat(${narrowColumns}, minmax(0, 1fr))`,
          } as CSSProperties
        }
      >
        {options.map((o) => {
          const chosen = o.value === value
          const className = cn(
            'settings-tile h-auto min-w-0 flex-col items-stretch justify-start gap-0 overflow-hidden rounded-[calc(var(--radius)+0.125rem)]! border border-control-border bg-background p-0! text-left font-normal select-none hover:bg-background hover:text-foreground data-[state=on]:border-foreground data-[state=on]:bg-background data-[state=on]:ring-1 data-[state=on]:ring-foreground branded:data-[state=on]:border-brand branded:data-[state=on]:ring-brand',
            hinted && '@max-[14.5rem]:flex-row @max-[14.5rem]:items-center',
          )
          const content = (
            <>
              <span
                aria-hidden
                className={cn(
                  'relative block aspect-[16/7] w-full overflow-hidden border-b bg-muted/40',
                  // Wide tiles are low, so what comes under them stays in view
                  (pairs || columns === 2) && '@md:aspect-[3/1]',
                  pairs && '@min-[40rem]:aspect-[16/7]',
                  hinted && '@max-md:aspect-[3/2] @max-[14.5rem]:w-24 @max-[14.5rem]:shrink-0 @max-[14.5rem]:border-r @max-[14.5rem]:border-b-0',
                )}
              >
                {o.preview}
                {chosen && (
                  <span className="settings-tile-check absolute top-1.5 right-1.5 flex size-5 items-center justify-center rounded-full bg-foreground text-background shadow-sm ring-2 ring-background branded:bg-brand branded:text-primary-foreground">
                    <Check className="size-3!" strokeWidth={3} />
                  </span>
                )}
              </span>
              <span className={cn('block min-w-0 px-2.5 py-1.5 roomy:px-3.5 roomy:py-2.5', hinted && '@max-md:px-1.5')}>
                {o.nameEditor ? (
                  <span className="flex">{o.nameEditor}</span>
                ) : (
                  <span className={cn('block truncate text-sm roomy:text-[0.9375rem]', chosen && 'font-medium', hinted && '@max-md:text-center @max-md:text-[0.8125rem]')}>{o.name}</span>
                )}
                {o.note && <span className="mt-0.5 flex min-w-0 items-start gap-1 text-xs text-muted-foreground">{o.note}</span>}
                {o.hint && (
                  <span className={cn('mt-0.5 line-clamp-3 text-xs leading-snug whitespace-normal text-muted-foreground roomy:text-[0.8125rem]', hinted && '@max-md:sr-only')}>
                    {o.hint}
                  </span>
                )}
              </span>
            </>
          )
          // A field can't be in a button: while the name is changed, the tile is none
          const tile = o.nameEditor ? (
            <div key={o.value} data-state={chosen ? 'on' : 'off'} className={cn('flex', className)}>
              {content}
            </div>
          ) : (
            <ToggleGroupItem key={o.value} value={o.value} aria-label={o.ariaLabel} className={className}>
              {content}
            </ToggleGroupItem>
          )
          return wrap && !o.nameEditor ? <Fragment key={o.value}>{wrap(o.value, tile)}</Fragment> : tile
        })}
        {onAdd && (
          <button
            type="button"
            onClick={onAdd}
            className="settings-add-tile flex min-h-20 min-w-0 flex-col items-center justify-center gap-1 rounded-[calc(var(--radius)+0.125rem)] border border-dashed border-control-border px-2 py-3 text-center text-sm roomy:text-[0.9375rem] outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            <Plus aria-hidden className="size-5 text-muted-foreground" />
            {addLabel}
            {addHint && <span className="text-xs text-muted-foreground roomy:text-[0.8125rem]">{addHint}</span>}
          </button>
        )}
      </ToggleGroup>
    </div>
  )
}

/** One of several names from a list that opens: for more options than fit in a bar (the fonts, each in its own) */
export function SelectMenu<T extends string>({
  label,
  value,
  onChange,
  options,
}: {
  label: string
  value: T
  onChange: (value: T) => void
  options: { value: T; name: string; fontFamily?: string }[]
}) {
  const chosen = options.find((o) => o.value === value)
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="sm" aria-label={`${label}: ${chosen?.name ?? ''}`} className="w-full justify-between border-control-border font-normal sm:w-56 roomy:h-9 roomy:w-72 roomy:text-sm roomy:pointer-coarse:h-10">
          <span className="truncate" style={{ fontFamily: chosen?.fontFamily }}>
            {chosen?.name}
          </span>
          <ChevronDown aria-hidden className="text-muted-foreground" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuRadioGroup value={value} onValueChange={(v) => onChange(v as T)}>
          {options.map((o) => (
            <DropdownMenuRadioItem key={o.value} value={o.value} style={{ fontFamily: o.fontFamily }}>
              {o.name}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/**
 * Colors as round swatches; the chosen one ringed in the text color, with a check, or its `face` if it has one (in Tactile, colored keys in round
 * wells: the ones not chosen pressed in, the chosen one standing up). Small enough to stand beside the
 * setting's name; they wrap only where even that is too narrow. Their names are in their labels (and a tooltip): the
 * row's hint can name the chosen one.
 */
export function SwatchPicker<T extends string>({
  label,
  value,
  onChange,
  options,
}: {
  label: string
  value: T
  onChange: (value: T) => void
  options: { value: T; name: string; color: string; face?: BuddyFace }[]
}) {
  return (
    <ToggleGroup
      type="single"
      value={value}
      onValueChange={(v) => v && onChange(v as T)}
      aria-label={label}
      spacing={1}
      className="flex-wrap"
    >
      {options.map((o) => (
        <ToggleGroupItem
          key={o.value}
          value={o.value}
          aria-label={o.name}
          title={o.name}
          className="settings-swatch-cup size-9 min-w-0 rounded-full! p-0 hover:bg-transparent data-[state=on]:bg-transparent pointer-coarse:size-10"
        >
          <span
            className={cn(
              'settings-swatch flex size-7 items-center justify-center rounded-full border border-control-border text-foreground ring-offset-2 ring-offset-card transition-shadow',
              o.value === value && 'ring-2 ring-foreground branded:ring-brand',
            )}
            style={{ backgroundColor: o.color }}
          >
            {o.value === value &&
              (o.face ? (
                // Static markup from lib/buddies.ts, no user content
                <svg aria-hidden viewBox={FACE_BOX} className="buddy buddy-face size-full!" dangerouslySetInnerHTML={{ __html: faceMarkup(o.face) }} />
              ) : (
                <Check aria-hidden className="size-3.5!" strokeWidth={3} />
              ))}
          </span>
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  )
}

/** An on/off setting: a row with the switch on the right */
export function SwitchRow({
  id,
  label,
  hint,
  checked,
  onChange,
  disabledReason,
  setting,
}: {
  id: string
  label: string
  hint?: ReactNode
  checked: boolean
  onChange: (checked: boolean) => void
  /** Why it can't be switched now: the switch is off and disabled, and the row says why */
  disabledReason?: ReactNode
  setting?: string
}) {
  return (
    <SettingRow label={label} hint={hint} htmlFor={id} setting={setting} disabledReason={disabledReason} nowrap>
      {/* An outlined track and a solid knob when off, so the switch and its state show at 3:1 or more */}
      <Switch
        id={id}
        checked={checked && !disabledReason}
        onCheckedChange={onChange}
        disabled={!!disabledReason}
        className="ml-auto shrink-0 data-unchecked:border-control-border data-unchecked:bg-muted dark:data-unchecked:bg-muted data-unchecked:**:data-[slot=switch-thumb]:bg-foreground/70"
      />
    </SettingRow>
  )
}

/** 0–100 %, with a dot marking the default (50 %, each texture's tuned strength) */
export function StrengthSlider({
  label,
  value,
  onChange,
}: {
  label: string
  value: number
  onChange: (value: number) => void
}) {
  return (
    <Slider
      thumbLabel={label}
      thumbValueText={`${value} %`}
      min={0}
      max={100}
      step={5}
      marker={TEXTURE_STRENGTH_DEFAULT}
      value={[value]}
      onValueChange={([v]) => onChange(v)}
      className="h-6 [--slider-thumb:1.5rem] **:data-[slot=slider-range]:bg-transparent **:data-[slot=slider-thumb]:size-(--slider-thumb) **:data-[slot=slider-thumb]:border-foreground/70 **:data-[slot=slider-thumb]:shadow-md **:data-[slot=slider-track]:h-(--slider-track,1.5rem)! **:data-[slot=slider-track]:border **:data-[slot=slider-track]:border-control-border **:data-[slot=slider-track]:bg-[color-mix(in_oklab,var(--muted)_60%,var(--background))]"
    />
  )
}
