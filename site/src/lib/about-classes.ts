// Classes the About page and its sections share (Tailwind needs the names written out)

/** Friendly: a soft round chip of a pastel, with the icon in its ink */
export const chip: Record<string, string> = {
  sky: 'friendly:bg-sky-soft friendly:text-sky',
  mint: 'friendly:bg-mint-soft friendly:text-mint',
  butter: 'friendly:bg-butter-soft friendly:text-butter',
  peach: 'friendly:bg-peach-soft friendly:text-peach',
  lilac: 'friendly:bg-lilac-soft friendly:text-lilac',
  rose: 'friendly:bg-rose-soft friendly:text-rose',
}

/** A link to read more, with room around it to tap (the box is taller than the text) */
export const readMore =
  'page-unscaled inline-flex min-h-11 items-center gap-1.5 text-base font-medium text-link underline underline-offset-4 outline-none hover:no-underline focus-visible:rounded-sm focus-visible:ring-2 focus-visible:ring-ring/60'
