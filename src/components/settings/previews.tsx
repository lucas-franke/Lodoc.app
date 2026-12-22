import { useTheme } from 'next-themes'
import type { CSSProperties } from 'react'
import { Buddy } from '@/components/Buddy'
import { useRootData } from '@/hooks/useRootData'
import { menuFamily, styleOf, TEXTURE_STRENGTH_DEFAULT, TINTS, type Appearance, type ThemeValues } from '@/lib/appearance'
import { cn } from '@/lib/utils'

// Small drawings for Settings: the styles' tiles and the papers', and the little signs in its bars. They take their
// colors from the tokens, so tint, contrast and corners show in them as they do in the app.

/**
 * A theme in a tiny window, in the contrast and light or dark of <html> and the tint it would have when chosen (it
 * brings its own, lib/appearance.ts withTheme): the page with a title, a line and a primary button. Friendly with its brand colour, a button in the chosen corners; Tactile on one surface, its sidebar
 * and card raised, the open row and the field pressed in. A buddy sits in the corner where the theme has the characters.
 */
export function StylePreview({
  look: { style, tint, corners, colorOn, characters },
}: {
  look: Pick<Appearance, 'style' | 'tint' | 'corners' | 'colorOn' | 'characters'>
}) {
  const contrast = useRootData('contrast')
  const dark = useTheme().resolvedTheme === 'dark'
  const hue = TINTS.find((t) => t.id === tint) ?? TINTS[0]
  const friendly = style === 'friendly'
  // Tactile's depth, unless high contrast keeps the lines
  const tactile = style === 'tactile' && contrast !== 'high'
  return (
    <span
      data-look
      data-style={style}
      data-tint={tint}
      // Where the tint shows, as it would in the app (tokens.css)
      data-tint-surfaces={colorOn !== 'accent'}
      data-accent={colorOn !== 'background' && tint !== 'neutral'}
      data-contrast={contrast}
      data-corners={corners}
      className={cn('absolute inset-0 flex bg-background text-foreground', dark && 'dark')}
      style={{ '--tint-h': hue.hue, '--tint-c': hue.chroma } as CSSProperties}
    >
      <span
        className={cn('flex w-[30%] shrink-0 flex-col gap-1 bg-sidebar p-1.5', tactile ? 'my-1.5 ml-1.5 rounded-md' : 'border-r')}
        style={tactile ? { boxShadow: 'var(--raise-sm)' } : undefined}
      >
        <span className="h-1 w-3/4 rounded-full bg-foreground/35" />
        <span
          className={cn('h-2.5 w-full rounded-full', friendly ? 'bg-brand-container' : tactile ? 'bg-background' : 'bg-sidebar-accent')}
          style={tactile ? { boxShadow: 'var(--press)' } : undefined}
        />
        <span className="h-1 w-2/3 rounded-full bg-foreground/20" />
      </span>
      <span className="relative flex min-w-0 flex-1 flex-col gap-1 p-2">
        <span className="h-1.5 w-1/2 rounded-full bg-foreground/70" />
        <span className="mt-0.5 h-1 w-full rounded-full bg-foreground/20" />
        <span className="h-1 w-2/3 rounded-full bg-foreground/20" />
        {tactile && <span className="mt-1 h-3.5 w-3/4 rounded-md bg-background" style={{ boxShadow: 'var(--raise-sm)' }} />}
        <span
          className={cn('mt-auto h-3 w-9 bg-primary', buttonShape(style, corners))}
          style={tactile ? { boxShadow: 'var(--raise-sm)' } : undefined}
        />
        {characters && <Buddy shape="arch" color="butter" face="glad" className="absolute right-1.5 bottom-1 size-6" />}
      </span>
    </span>
  )
}

/**
 * An own theme as a sample card: "Ag" in its font on its paper, with a button in its tint and corners, and a buddy
 * where it has the characters. Another kind of picture than the ready-made themes' windows on purpose, so an own
 * theme never looks like one of them, however close its values are.
 */
export function ThemeCard({ theme }: { theme: ThemeValues }) {
  const contrast = useRootData('contrast')
  const dark = useTheme().resolvedTheme === 'dark'
  const { style, corners } = theme
  const tint = TINTS.find((t) => t.id === theme.tint) ?? TINTS[0]
  const wash = theme.gradient && styleOf(style).gradient && contrast !== 'high' && tint.chroma > 0
  return (
    <span
      data-look
      data-theme-card
      data-style={style}
      data-tint={theme.tint}
      data-tint-surfaces={theme.colorOn !== 'accent'}
      data-accent={theme.colorOn !== 'background' && theme.tint !== 'neutral'}
      data-contrast={contrast}
      data-corners={corners}
      className={cn('absolute inset-0 block text-foreground', dark && 'dark')}
      style={{ '--tint-h': tint.hue, '--tint-c': tint.chroma, '--texture-strength': theme.textureStrength / TEXTURE_STRENGTH_DEFAULT } as CSSProperties}
    >
      <span
        data-texture-sample={theme.texture}
        className={cn('flex size-full items-center gap-2.5 bg-background px-3', theme.characters && 'pr-9')}
        style={wash ? { backgroundImage: `linear-gradient(to bottom right, oklch(${dark ? '0.4 0.07' : '0.9 0.06'} ${tint.hue} / 0.7), transparent 65%)` } : undefined}
      >
        {/* Above the texture, which the page draws over its background only */}
        <span className="relative z-1 text-[1.75rem] leading-none font-semibold" style={{ fontFamily: menuFamily(theme.uiFont) }}>
          Ag
        </span>
        <span
          className={cn('relative z-1 h-3 w-8 bg-primary', buttonShape(style, corners))}
          style={style === 'tactile' && contrast !== 'high' ? { boxShadow: 'var(--raise-sm)' } : undefined}
        />
        {theme.characters && <Buddy shape="bloom" color="sky" face="happy" className="absolute right-1.5 bottom-1 z-1 size-6" />}
      </span>
    </span>
  )
}

/** The corners of a small button in a style */
const buttonShape = (style: Appearance['style'], corners: Appearance['corners']) =>
  corners === 'sharp' ? 'rounded-none' : style === 'tactile' || (style === 'friendly' && corners === 'round') ? 'rounded-full' : style === 'friendly' ? 'rounded-[6px]' : 'rounded-[3px]'

/** A window outline with its sidebar against the edge or floating inside it, for the Sidebar bar */
export function SidebarGlyph({ floating }: { floating: boolean }) {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={1.4} strokeLinejoin="round">
      <rect x="1.5" y="2.5" width="13" height="11" rx="2" />
      {floating ? <rect x="3.5" y="4.5" width="3.5" height="7" rx="1" /> : <path d="M6 2.5v11" />}
    </svg>
  )
}

/** "Ag" in a font, for the Font bar */
export function FontSample({ font }: { font: 'sans' | 'serif' }) {
  return (
    <span data-font-sample={font} className="text-[15px] leading-none font-semibold">
      Ag
    </span>
  )
}

/** The paper itself, with two lines of text on it */
export function TexturePreview({ texture }: { texture: string }) {
  return (
    <span data-texture-sample={texture} className="flex size-full flex-col justify-end gap-1 bg-background p-2.5">
      <span className="h-1 w-3/4 rounded-full bg-foreground/25" />
      <span className="h-1 w-1/2 rounded-full bg-foreground/25" />
    </span>
  )
}

