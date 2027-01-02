import { getEditorSettings, type Clock, type DateFormat } from './editor-settings'

const MINUTE = 60 * 1000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

const relative = new Intl.RelativeTimeFormat('en', { numeric: 'auto' })
// One date style everywhere, the same in every browser language: 20 Oct 2026, 14:05, unless another one was chosen in
// Settings › Editor
const two = (n: number) => String(n).padStart(2, '0')
const weekday = new Intl.DateTimeFormat('en', { weekday: 'long' })
const monthShort = new Intl.DateTimeFormat('en', { month: 'short' })
const monthLong = new Intl.DateTimeFormat('en', { month: 'long' })

/** "just now", "5 minutes ago", "yesterday", "3 days ago"; older than a week → a date. */
export function formatRelative(time: number, now = Date.now()) {
  const diff = time - now
  const abs = Math.abs(diff)
  if (abs < MINUTE) return 'just now'
  if (abs < HOUR) return relative.format(Math.round(diff / MINUTE), 'minute')
  if (abs < DAY) return relative.format(Math.round(diff / HOUR), 'hour')
  if (abs < 7 * DAY) return relative.format(Math.round(diff / DAY), 'day')
  return formatDate(time)
}

/** "2026-10-20" in local time: a calendar day as a key */
export function dayKey(time: number | Date = new Date()) {
  const d = new Date(time)
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`
}

/** "20 Oct 2026", or the date as it was chosen in Settings › Editor */
export function formatDate(time: number | Date, format: DateFormat = getEditorSettings().dateFormat) {
  const d = new Date(time)
  const [day, month, year] = [d.getDate(), d.getMonth() + 1, d.getFullYear()]
  switch (format) {
    case 'D MMM YYYY': return `${day} ${monthShort.format(d)} ${year}`
    case 'MMM D, YYYY': return `${monthShort.format(d)} ${day}, ${year}`
    case 'DD.MM.YYYY': return `${two(day)}.${two(month)}.${year}`
    case 'DD/MM/YYYY': return `${two(day)}/${two(month)}/${year}`
    case 'MM/DD/YYYY': return `${two(month)}/${two(day)}/${year}`
    case 'YYYY-MM-DD': return dayKey(d)
  }
}

/** "Tuesday, 20 October 2026"; "Tuesday, October 20, 2026" where the month was chosen to come first. Always in words: it is a title or a heading */
export function formatLongDate(time: number | Date, format: DateFormat = getEditorSettings().dateFormat) {
  const d = new Date(time)
  const date = format.startsWith('M') ? `${monthLong.format(d)} ${d.getDate()}, ${d.getFullYear()}` : `${d.getDate()} ${monthLong.format(d)} ${d.getFullYear()}`
  return `${weekday.format(d)}, ${date}`
}

/** "14:05", or "2:05 PM" */
export function formatTime(time: number | Date, clock: Clock = getEditorSettings().clock) {
  const d = new Date(time)
  const [hours, minutes] = [d.getHours(), two(d.getMinutes())]
  return clock === '24' ? `${two(hours)}:${minutes}` : `${hours % 12 || 12}:${minutes} ${hours < 12 ? 'AM' : 'PM'}`
}

/** "20 Oct 2026, 14:05": full date and time, for tooltips. */
export const formatDateTime = (time: number | Date) => `${formatDate(time)}, ${formatTime(time)}`

/** "1 note", "3 notes" */
export const plural = (n: number, word: string) => `${n.toLocaleString('en')} ${word}${n === 1 ? '' : 's'}`
