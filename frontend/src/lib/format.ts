/** Formatting for money, dates, times and counts (spec 2.5). */

import { DAYS_LONG, DAYS_SHORT, MONTHS_LONG, MONTHS_SHORT, daysBetween, parseDate, weekday } from './dates'

const money = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  currencyDisplay: 'code',
  maximumFractionDigits: 0,
})
const grouped = new Intl.NumberFormat('en-US')

/** `USD 48,000`. Every amount shows its currency. */
export function formatMoney(value: number): string {
  // Intl puts a no-break space after the code. A plain space reads the same and is easier to match.
  return money.format(value).replace(/\u00a0/g, ' ')
}

/** `48,000`, for places where `USD` is already written beside the number. */
export function formatAmount(value: number): string {
  return grouped.format(value)
}

/** Axis numbers: `0`, `500`, `50K`, `1.2M`. `USD` goes in the axis title. */
export function formatCompact(value: number): string {
  const abs = Math.abs(value)
  if (abs >= 1_000_000) return `${+(value / 1_000_000).toFixed(1)}M`
  if (abs >= 1_000) return `${+(value / 1_000).toFixed(1)}K`
  return String(value)
}

/** `15 Jun 2026`, never `06/15/26`. */
export function formatDate(value: string): string {
  const { year, month, day } = parseDate(value)
  return `${day} ${MONTHS_SHORT[month - 1]} ${year}`
}

/** `Monday 15 June 2026` */
export function formatLongDate(value: string): string {
  const { year, month, day } = parseDate(value)
  return `${DAYS_LONG[weekday(value)]} ${day} ${MONTHS_LONG[month - 1]} ${year}`
}

/** `Tue 22 Dec` */
export function formatDayMonth(value: string): string {
  const { month, day } = parseDate(value)
  return `${DAYS_SHORT[weekday(value)]} ${day} ${MONTHS_SHORT[month - 1]}`
}

/** The team's time zone (RUN-8). The server says which in `/api/meta`; until then, and in tests, it is this one. */
let teamZone = 'Europe/Berlin'
let teamClock = clockFor(teamZone)

function clockFor(timeZone: string) {
  return new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  })
}

export function setTeamTimeZone(timeZone: string) {
  if (timeZone === teamZone) return
  teamClock = clockFor(timeZone)
  teamZone = timeZone
}

/** What the team's clocks read at a moment, to the minute: `2026-06-15T09:30`. */
function teamReading(instant: number): string {
  const parts = Object.fromEntries(teamClock.formatToParts(instant).map(({ type, value }) => [type, value]))
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`
}

/** 24-hour time in the team's time zone: `09:30`. The input is a UTC timestamp. */
export function formatTime(timestamp: string): string {
  return toDateTimeInput(timestamp).slice(11)
}

/** `15 Jun 2026, 09:30`: when something happened. */
export function formatWhen(timestamp: string): string {
  return `${formatDate(teamDate(timestamp))}, ${formatTime(timestamp)}`
}

/** Recent activity's time: `Today, 09:12`, `Yesterday, 16:40`, `18 Dec, 11:05`, and with the year when it isn't this year. */
export function formatRecent(timestamp: string, today: string): string {
  const day = teamDate(timestamp)
  const diff = daysBetween(day, today)
  if (diff === 0) return `Today, ${formatTime(timestamp)}`
  if (diff === 1) return `Yesterday, ${formatTime(timestamp)}`
  const { year, month, day: dayOfMonth } = parseDate(day)
  const sameYear = year === parseDate(today).year
  return `${dayOfMonth} ${MONTHS_SHORT[month - 1]}${sameYear ? '' : ` ${year}`}, ${formatTime(timestamp)}`
}

/** What a `datetime-local` field holds for a UTC timestamp: the team's date and time, `2026-06-15T09:30`. */
export function toDateTimeInput(timestamp: string): string {
  return teamReading(Date.parse(timestamp))
}

const DAY_IN_MS = 86_400_000

/**
 * The moment the team's clocks read this, written as if it were UTC. On the two days the clocks change, an hour that
 * happens twice means the first, and an hour that never happens moves on by one.
 */
function momentOf(reading: number): number {
  const offset = (instant: number) => Date.parse(`${teamReading(instant)}Z`) - instant
  // A clock change is never more than a day from one of these two.
  const earlier = reading - offset(reading - DAY_IN_MS)
  const later = reading - offset(reading + DAY_IN_MS)
  const matching = [earlier, later].filter((instant) => instant + offset(instant) === reading)
  return matching.length > 0 ? Math.min(...matching) : earlier
}

/** The UTC timestamp for what a `datetime-local` field holds, which is the team's time. `''` when it isn't a time. */
export function fromDateTimeInput(value: string): string {
  const reading = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value) ? Date.parse(`${value}Z`) : Number.NaN
  if (Number.isNaN(reading)) return ''
  return new Date(momentOf(reading)).toISOString().replace(/\.\d{3}Z$/, 'Z')
}

/** The calendar date of a UTC timestamp in the team's time zone, as `YYYY-MM-DD`. */
export function teamDate(timestamp: string): string {
  return toDateTimeInput(timestamp).slice(0, 10)
}

/** `1 contact`, `2 contacts`. Pass the plural for words that need more than an s. */
export function plural(count: number, singular: string, pluralForm?: string): string {
  return `${grouped.format(count)} ${count === 1 ? singular : (pluralForm ?? `${singular}s`)}`
}

/** `a`, `a and b`, `a, b and c`. */
export function joinList(parts: string[]): string {
  if (parts.length <= 1) return parts.join('')
  return `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`
}

/** `3 contacts, 2 deals and 11 activities`. Kinds with nothing in them are left out. */
export function countsSentence(counts: { contacts?: number; deals?: number; activities?: number }): string {
  const parts: string[] = []
  if (counts.contacts) parts.push(plural(counts.contacts, 'contact'))
  if (counts.deals) parts.push(plural(counts.deals, 'deal'))
  if (counts.activities) parts.push(plural(counts.activities, 'activity', 'activities'))
  return joinList(parts)
}

/** A follow-up's due label: `9 days overdue`, `Today`, `Tomorrow` or `Tue 22 Dec`. */
export function dueLabel(due: string, today: string): string {
  const diff = daysBetween(today, due)
  if (diff < 0) return `${-diff} ${diff === -1 ? 'day' : 'days'} overdue`
  if (diff === 0) return 'Today'
  if (diff === 1) return 'Tomorrow'
  return formatDayMonth(due)
}

/** A web address as the link should point: a bare `example.com` becomes `https://example.com`. */
export function websiteHref(website: string): string {
  return /^https?:\/\//i.test(website) ? website : `https://${website}`
}

/** A web address as it reads on screen: no scheme and no trailing slash. */
export function websiteLabel(website: string): string {
  return website.replace(/^https?:\/\//i, '').replace(/\/$/, '')
}
