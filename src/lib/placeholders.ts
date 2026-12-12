// What a template leaves open, filled in when a note is made from it: {{title}}, {{date}}, {{time}} and
// {{date:DD.MM.YYYY}}, written like Obsidian's Templates and Daily notes do (the formats are Moment's), and the
// common lookups of its Templater plugin (<% tp.file.title %>, <% tp.date.now("YYYY-MM-DD") %>). Templater's scripts
// are never run: what isn't understood here stays in the text as it is. Pure functions, without the database.

export interface Filling {
  /** The new note's title, for {{title}} */
  title: string
  now?: Date
  /** The language of month and day names; missing = the browser's, as Obsidian takes the system's */
  locale?: string
}

const DATE = 'YYYY-MM-DD'
const TIME = 'HH:mm'

const PLACEHOLDER = /\{\{\s*(title|date|time|yesterday|tomorrow)\s*(?::([^}]+))?\}\}/gi
const TITLE_PLACEHOLDER = /\{\{\s*title\s*\}\}|<%[-_]?\s*tp\.file\.title\s*[-_]?%>/i
const TEMPLATER = /<%[-_]?\s*(tp\.[^%]*?)\s*[-_]?%>/g

/** Whether the text asks for the new note's title */
export const hasTitlePlaceholder = (text: string) => TITLE_PLACEHOLDER.test(text)

/** The same for a note's whole content (its text, wherever it is) */
export function contentHasTitlePlaceholder(content: unknown): boolean {
  if (typeof content === 'string') return hasTitlePlaceholder(content)
  if (Array.isArray(content)) return content.some(contentHasTitlePlaceholder)
  return !!content && typeof content === 'object' && Object.values(content).some(contentHasTitlePlaceholder)
}

const two = (n: number) => String(n).padStart(2, '0')
const addDays = (date: Date, days: number) => {
  const next = new Date(date)
  next.setDate(next.getDate() + days)
  return next
}
const browserLocale = () => (typeof navigator !== 'undefined' && navigator.language) || 'en'

/** ISO week and the year it belongs to */
function isoWeek(date: Date) {
  const day = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()))
  day.setUTCDate(day.getUTCDate() + 4 - (day.getUTCDay() || 7)) // its week's Thursday
  const year = day.getUTCFullYear()
  return { year, week: Math.ceil(((day.getTime() - Date.UTC(year, 0, 1)) / 86_400_000 + 1) / 7) }
}

function ordinal(n: number, locale: string) {
  if (!/^en\b/i.test(locale)) return `${n}.`
  const suffix = n % 100 >= 11 && n % 100 <= 13 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th')
  return n + suffix
}

/** Moment's format tokens, longest first; text in [brackets] is kept as written */
const TOKEN = /\[([^\]]*)\]|YYYY|YY|GGGG|gggg|MMMM|MMM|MM|Mo|M|DDDD|DDD|DD|Do|D|dddd|ddd|dd|d|E|WW|ww|W|w|Q|HH|H|hh|h|mm|m|ss|s|SSS|A|a|LLLL|LLL|LL|LTS|LT|L|X|x/g

/** A date in one of Moment's formats ("DD.MM.YYYY", "dddd, D MMMM"), as Obsidian's templates write them */
export function formatMoment(date: Date, format: string, locale = browserLocale()): string {
  const name = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(locale, options).format(date)
  return format.replace(TOKEN, (token, literal: string | undefined) => {
    if (literal !== undefined) return literal
    switch (token) {
      case 'YYYY': return String(date.getFullYear())
      case 'YY': return two(date.getFullYear() % 100)
      case 'GGGG': case 'gggg': return String(isoWeek(date).year)
      case 'MMMM': return name({ month: 'long' })
      case 'MMM': return name({ month: 'short' })
      case 'MM': return two(date.getMonth() + 1)
      case 'Mo': return ordinal(date.getMonth() + 1, locale)
      case 'M': return String(date.getMonth() + 1)
      case 'DDDD': case 'DDD': {
        const day = Math.round((Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) - Date.UTC(date.getFullYear(), 0, 0)) / 86_400_000)
        return token === 'DDDD' ? String(day).padStart(3, '0') : String(day)
      }
      case 'DD': return two(date.getDate())
      case 'Do': return ordinal(date.getDate(), locale)
      case 'D': return String(date.getDate())
      case 'dddd': return name({ weekday: 'long' })
      case 'ddd': return name({ weekday: 'short' })
      case 'dd': return name({ weekday: 'short' }).slice(0, 2)
      case 'd': return String(date.getDay())
      case 'E': return String(date.getDay() || 7)
      case 'WW': case 'ww': return two(isoWeek(date).week)
      case 'W': case 'w': return String(isoWeek(date).week)
      case 'Q': return String(Math.floor(date.getMonth() / 3) + 1)
      case 'HH': return two(date.getHours())
      case 'H': return String(date.getHours())
      case 'hh': return two(date.getHours() % 12 || 12)
      case 'h': return String(date.getHours() % 12 || 12)
      case 'mm': return two(date.getMinutes())
      case 'm': return String(date.getMinutes())
      case 'ss': return two(date.getSeconds())
      case 's': return String(date.getSeconds())
      case 'SSS': return String(date.getMilliseconds()).padStart(3, '0')
      case 'A': return date.getHours() < 12 ? 'AM' : 'PM'
      case 'a': return date.getHours() < 12 ? 'am' : 'pm'
      case 'L': return name({ year: 'numeric', month: '2-digit', day: '2-digit' })
      case 'LL': return name({ dateStyle: 'long' })
      case 'LLL': return name({ dateStyle: 'long', timeStyle: 'short' })
      case 'LLLL': return name({ dateStyle: 'full', timeStyle: 'short' })
      case 'LT': return name({ timeStyle: 'short' })
      case 'LTS': return name({ timeStyle: 'medium' })
      case 'X': return String(Math.floor(date.getTime() / 1000))
      case 'x': return String(date.getTime())
      default: return token
    }
  })
}

const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')

/**
 * The day a file name stands for in a Moment format, as "2026-10-20", or null when it doesn't fit. For finding
 * the daily notes in an imported vault.
 */
export function parseDay(text: string, format: string, locale = browserLocale()): string | null {
  const parts: string[] = []
  let pattern = ''
  let last = 0
  const months = (style: 'long' | 'short') =>
    [locale, 'en'].flatMap((l) => Array.from({ length: 12 }, (_, i) => new Intl.DateTimeFormat(l, { month: style }).format(new Date(2026, i, 1)).toLowerCase()))
  const take = (part: string, source: string) => {
    parts.push(part)
    pattern += `(${source})`
  }
  for (const m of format.matchAll(TOKEN)) {
    pattern += escapeRegExp(format.slice(last, m.index))
    last = m.index + m[0].length
    const token = m[0]
    if (m[1] !== undefined) pattern += escapeRegExp(m[1])
    else if (token === 'YYYY') take('year', '\\d{4}')
    else if (token === 'YY') take('shortYear', '\\d{2}')
    else if (token === 'MM') take('month', '\\d{2}')
    else if (token === 'M') take('month', '\\d{1,2}')
    else if (token === 'MMMM' || token === 'MMM') take(token, [...months(token === 'MMMM' ? 'long' : 'short')].map(escapeRegExp).join('|'))
    else if (token === 'DD') take('day', '\\d{2}')
    else if (token === 'D') take('day', '\\d{1,2}')
    else if (token === 'Do') {
      take('day', '\\d{1,2}')
      pattern += '(?:st|nd|rd|th|\\.)?'
    }
    else if (/^d{2,4}$/.test(token)) pattern += '\\p{L}+\\.?'
    else pattern += '\\d+'
  }
  pattern += escapeRegExp(format.slice(last))
  const match = new RegExp(`^${pattern}$`, 'iu').exec(text)
  if (!match) return null
  const found: Record<string, number> = {}
  parts.forEach((part, i) => {
    const value = match[i + 1]
    let n = Number(value)
    if (part === 'MMMM' || part === 'MMM') n = (months(part === 'MMMM' ? 'long' : 'short').indexOf(value.toLowerCase()) % 12) + 1
    found[part === 'MMMM' || part === 'MMM' ? 'month' : part === 'shortYear' ? 'year' : part] = part === 'shortYear' ? 2000 + n : n
  })
  const { year, month, day } = found
  if (!year || !month || !day) return null
  const date = new Date(year, month - 1, day)
  if (date.getMonth() !== month - 1 || date.getDate() !== day) return null
  return `${year}-${two(month)}-${two(day)}`
}

/** A Templater expression's value, or null for anything but the plain lookups */
function templater(expression: string, { title, now = new Date(), locale }: Filling): string | null {
  if (expression === 'tp.file.title') return title
  // Where the cursor goes afterwards: nothing to show
  if (/^tp\.file\.cursor\(\s*\d*\s*\)$/.test(expression)) return ''
  const call = /^tp\.(date\.(?:now|tomorrow|yesterday)|file\.(?:creation_date|last_modified_date))\(\s*(?:(["'])(.*?)\2)?\s*(?:,\s*(-?\d+)\s*)?\)$/.exec(expression)
  if (!call) return null
  const [, name, , format, offset] = call
  const days = name === 'date.tomorrow' ? 1 : name === 'date.yesterday' ? -1 : name === 'date.now' ? Number(offset ?? 0) : 0
  return formatMoment(addDays(now, days), format || (name.startsWith('file') ? `${DATE} ${TIME}` : DATE), locale)
}

/** The text with everything a template leaves open filled in */
export function fillText(text: string, filling: Filling): string {
  if (!text.includes('{{') && !text.includes('<%')) return text
  const { title, now = new Date(), locale } = filling
  return text
    .replace(PLACEHOLDER, (_, name: string, format?: string) => {
      switch (name.toLowerCase()) {
        case 'title': return title
        case 'time': return formatMoment(now, format ?? TIME, locale)
        case 'yesterday': return formatMoment(addDays(now, -1), format ?? DATE, locale)
        case 'tomorrow': return formatMoment(addDays(now, 1), format ?? DATE, locale)
        default: return formatMoment(now, format ?? DATE, locale)
      }
    })
    .replace(TEMPLATER, (whole, expression: string) => templater(expression, filling) ?? whole)
}

type Inline = { type?: string; text?: string; href?: string; content?: unknown; props?: Record<string, unknown> }
type Block = { type?: string; props?: Record<string, unknown>; content?: unknown; children?: unknown[] }

const inlineText = (content: unknown) =>
  Array.isArray(content) ? (content as Inline[]).map((i) => i.text ?? '').join('') : ''

/**
 * A template's content with everything filled in, as a new copy. A first "# Heading" that only repeats the title is
 * left out: Obsidian's templates often start with "# {{title}}", and here the title already stands above the text.
 */
export function fillContent<T>(content: T[], filling: Filling): T[] {
  const fill = (value: unknown, key = ''): unknown => {
    if (typeof value === 'string') return key === 'text' || key === 'href' || key === 'caption' || key === 'alias' ? fillText(value, filling) : value
    if (Array.isArray(value)) return value.map((v) => fill(v))
    if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, fill(v, k)]))
    return value
  }
  const filled = content.map((block) => fill(block) as T)
  const first = content[0] as Block | undefined
  const repeatsTitle =
    first?.type === 'heading' &&
    (first.props?.level ?? 1) === 1 &&
    hasTitlePlaceholder(inlineText(first.content)) &&
    inlineText((filled[0] as Block).content).trim() === filling.title.trim()
  // What is nested under the heading stays
  return repeatsTitle ? [...((first.children?.length ? (filled[0] as Block).children : []) as T[]), ...filled.slice(1)] : filled
}
