import { describe, expect, it } from 'vitest'
// The backend reads this same file, so both sides agree on what "late" means (RUL-8).
import lateCases from '../../../backend/tests/late_cases.json'
import { addDays, daysBetween, isLate, isOverdue, monthWindow, parseDate, weekday } from './dates'

describe('lib/dates: plain dates', () => {
  it('RUL-8 splits a date, and a timestamp that starts with one', () => {
    expect(parseDate('2026-06-15')).toEqual({ year: 2026, month: 6, day: 15 })
    expect(parseDate('2026-06-15T09:30:00Z')).toEqual({ year: 2026, month: 6, day: 15 })
  })

  it('DSH-6 finds the weekday without a time zone', () => {
    expect(weekday('2026-06-15')).toBe(1)
    expect(weekday('2026-12-20')).toBe(0)
  })

  it('DSH-6 counts days across month ends, year ends and leap days', () => {
    expect(daysBetween('2026-06-15', '2026-06-16')).toBe(1)
    expect(daysBetween('2026-06-15', '2026-06-14')).toBe(-1)
    expect(daysBetween('2026-12-31', '2027-01-01')).toBe(1)
    expect(daysBetween('2028-02-28', '2028-03-01')).toBe(2)
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28')
  })
})

describe('lib/dates: isLate', () => {
  it.each(lateCases)('RUL-8 $name', ({ stage, close_date, today, late }) => {
    const open = !['won', 'lost'].includes(stage)
    expect(isLate(open, close_date, today)).toBe(late)
  })
})

describe('lib/dates: isOverdue', () => {
  const today = '2026-06-15'

  it('DSH-6 is overdue when not done and before today', () => {
    expect(isOverdue('2026-06-14', false, today)).toBe(true)
    expect(isOverdue('2026-05-01', false, today)).toBe(true)
  })

  it('DSH-6 is not overdue today or later', () => {
    expect(isOverdue('2026-06-15', false, today)).toBe(false)
    expect(isOverdue('2026-06-16', false, today)).toBe(false)
  })

  it('DSH-6 is not overdue when done, or when there is no date', () => {
    expect(isOverdue('2026-06-01', true, today)).toBe(false)
    expect(isOverdue(null, false, today)).toBe(false)
  })
})

describe('lib/dates: month windows', () => {
  it('DSH-1 gives the last 12 months, oldest first, ending with this one', () => {
    const months = monthWindow('2026-06-15', 12)
    expect(months).toHaveLength(12)
    expect(months[0].key).toBe('2025-07')
    expect(months[11].key).toBe('2026-06')
    expect(months.map((month) => month.partial)).toEqual([...Array(11).fill(false), true])
  })

  it('DSH-1 shows the year where it changes, at January', () => {
    const months = monthWindow('2026-06-15', 12)
    expect(months.map((month) => month.label)).toEqual([
      'Jul',
      'Aug',
      'Sep',
      'Oct',
      'Nov',
      'Dec',
      'Jan 2026',
      'Feb',
      'Mar',
      'Apr',
      'May',
      'Jun',
    ])
  })

  it('DSH-1 handles a window that ends in January', () => {
    const months = monthWindow('2027-01-10', 12)
    expect(months[0].key).toBe('2026-02')
    expect(months[11].label).toBe('Jan 2027')
    expect(months[11].long).toBe('January 2027')
  })

  it('DSH-1 gives a one-letter initial for narrow axes', () => {
    expect(monthWindow('2026-06-15', 3).map((month) => month.initial)).toEqual(['A', 'M', 'J'])
  })
})
