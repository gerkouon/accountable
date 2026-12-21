/**
 * Plain dates (`YYYY-MM-DD`) and the rules that depend on today's date. Every function that needs
 * "today" takes it as an argument. Nothing here reads the browser's clock (plan, risk 5): the
 * server owns today and sends it in `/api/meta`.
 */

export const MONTHS_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const
export const MONTHS_LONG = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const
export const DAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const
export const DAYS_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const

/** Splits `2026-06-15` (or a timestamp that starts with a date) into numbers. */
export function parseDate(value: string): { year: number; month: number; day: number } {
  const [year, month, day] = value.slice(0, 10).split('-').map(Number)
  return { year, month, day }
}

function toUtcDay(value: string): number {
  const { year, month, day } = parseDate(value)
  return Date.UTC(year, month - 1, day) / 86_400_000
}

/** Day of the week for a plain date, 0 for Sunday. No time zone is involved. */
export function weekday(value: string): number {
  return new Date(toUtcDay(value) * 86_400_000).getUTCDay()
}

/** Whole days from `from` to `to`. Positive when `to` is later. */
export function daysBetween(from: string, to: string): number {
  return Math.round(toUtcDay(to) - toUtcDay(from))
}

export function addDays(value: string, days: number): string {
  return new Date((toUtcDay(value) + days) * 86_400_000).toISOString().slice(0, 10)
}

/** RUL-8: a deal is late when it is open, has a close date, and that date is before today. */
export function isLate(open: boolean, closeDate: string | null | undefined, today: string): boolean {
  return open && !!closeDate && closeDate < today
}

/** DSH-6: a follow-up is overdue when it isn't done and its date is before today. */
export function isOverdue(followUpDate: string | null | undefined, done: boolean, today: string): boolean {
  return !done && !!followUpDate && followUpDate < today
}

export type MonthBucket = {
  /** `2026-06` */
  key: string
  year: number
  month: number
  /** `Jun`, or `Jan 2027` in January, so the year shows where it changes. */
  label: string
  /** `J` for narrow axes. */
  initial: string
  /** `June 2026`, for tooltips. */
  long: string
  /** The month in progress, which has only part of its days. */
  partial: boolean
}

/** DSH-1: the last `months` calendar months, oldest first, including the current month so far. */
export function monthWindow(today: string, months: number): MonthBucket[] {
  const { year, month } = parseDate(today)
  const current = year * 12 + (month - 1)
  const buckets: MonthBucket[] = []
  for (let back = months - 1; back >= 0; back--) {
    const index = current - back
    const y = Math.floor(index / 12)
    const m = (index % 12) + 1
    buckets.push({
      key: `${y}-${String(m).padStart(2, '0')}`,
      year: y,
      month: m,
      label: m === 1 ? `${MONTHS_SHORT[0]} ${y}` : MONTHS_SHORT[m - 1],
      initial: MONTHS_SHORT[m - 1].slice(0, 1),
      long: `${MONTHS_LONG[m - 1]} ${y}`,
      partial: back === 0,
    })
  }
  return buckets
}
