import { describe, expect, it } from 'vitest'
import {
  countsSentence,
  dueLabel,
  formatCompact,
  formatDate,
  formatDayMonth,
  formatLongDate,
  formatRecent,
  formatMoney,
  formatTime,
  formatWhen,
  fromDateTimeInput,
  toDateTimeInput,
  joinList,
  plural,
  websiteHref,
  websiteLabel,
} from './format'

describe('lib/format: money and numbers', () => {
  it('DSH-2 writes money with its currency', () => {
    expect(formatMoney(48000)).toBe('USD 48,000')
    expect(formatMoney(0)).toBe('USD 0')
  })

  it('PIP-5 writes large values with separators and no decimals', () => {
    expect(formatMoney(1234567)).toBe('USD 1,234,567')
    expect(formatMoney(36500)).toBe('USD 36,500')
  })

  it('DSH-3 shortens axis numbers', () => {
    expect(formatCompact(0)).toBe('0')
    expect(formatCompact(500)).toBe('500')
    expect(formatCompact(1500)).toBe('1.5K')
    expect(formatCompact(50000)).toBe('50K')
    expect(formatCompact(1000000)).toBe('1M')
    expect(formatCompact(1200000)).toBe('1.2M')
  })
})

describe('lib/format: dates and times', () => {
  it('DET-6 writes dates as 15 Jun 2026, never 06/15/26', () => {
    expect(formatDate('2026-06-15')).toBe('15 Jun 2026')
    expect(formatDate('2026-01-02')).toBe('2 Jan 2026')
  })

  it('DSH-6 writes the long date and the short day', () => {
    expect(formatLongDate('2026-06-15')).toBe('Monday 15 June 2026')
    expect(formatDayMonth('2026-12-22')).toBe('Tue 22 Dec')
  })

  it('DET-6 writes times on a 24-hour clock', () => {
    // Built from local parts, so the test gives the same answer in every time zone.
    expect(formatTime(new Date(2026, 5, 15, 9, 5).toISOString())).toBe('09:05')
    expect(formatTime(new Date(2026, 5, 15, 17, 30).toISOString())).toBe('17:30')
    expect(formatTime(new Date(2026, 5, 15, 0, 0).toISOString())).toBe('00:00')
  })
})

describe('lib/format: counts', () => {
  it('TBL-1 uses the singular for one and the plural otherwise', () => {
    expect(plural(1, 'contact')).toBe('1 contact')
    expect(plural(0, 'contact')).toBe('0 contacts')
    expect(plural(24, 'organization')).toBe('24 organizations')
    expect(plural(2, 'activity', 'activities')).toBe('2 activities')
  })

  it('RUL-1 joins a list with commas and "and"', () => {
    expect(joinList([])).toBe('')
    expect(joinList(['a'])).toBe('a')
    expect(joinList(['a', 'b'])).toBe('a and b')
    expect(joinList(['a', 'b', 'c'])).toBe('a, b and c')
  })

  it('RUL-1 writes what a delete takes along', () => {
    expect(countsSentence({ contacts: 3, deals: 2, activities: 11 })).toBe('3 contacts, 2 deals and 11 activities')
    expect(countsSentence({ contacts: 1, deals: 1, activities: 0 })).toBe('1 contact and 1 deal')
    expect(countsSentence({ contacts: 0, deals: 0, activities: 1 })).toBe('1 activity')
    expect(countsSentence({ contacts: 0, deals: 0, activities: 0 })).toBe('')
  })
})

describe('lib/format: follow-up due labels', () => {
  const today = '2026-12-20'

  it('DSH-6 says Today and Tomorrow', () => {
    expect(dueLabel('2026-12-20', today)).toBe('Today')
    expect(dueLabel('2026-12-21', today)).toBe('Tomorrow')
  })

  it('DSH-6 writes a later day with its weekday', () => {
    expect(dueLabel('2026-12-22', today)).toBe('Tue 22 Dec')
  })

  it('DSH-6 counts the days overdue', () => {
    expect(dueLabel('2026-12-19', today)).toBe('1 day overdue')
    expect(dueLabel('2026-12-11', today)).toBe('9 days overdue')
  })

  it('DSH-6 counts across a month and a year', () => {
    expect(dueLabel('2026-12-30', '2027-01-02')).toBe('3 days overdue')
    expect(dueLabel('2027-01-01', '2026-12-31')).toBe('Tomorrow')
  })
})

describe('lib/format: websites', () => {
  it('DET-1 links a bare address with https', () => {
    expect(websiteHref('example.com')).toBe('https://example.com')
    expect(websiteHref('http://example.com/a')).toBe('http://example.com/a')
  })

  it('DET-1 shows an address without the scheme or a trailing slash', () => {
    expect(websiteLabel('https://example.com/')).toBe('example.com')
    expect(websiteLabel('example.com/team')).toBe('example.com/team')
  })
})

describe('lib/format: date and time fields', () => {
  // The expected values are built from local parts, so the tests hold in any time zone.
  const local = (hour: number, minute: number) => new Date(2026, 5, 15, hour, minute)

  it('DET-6 writes when something happened as a date and a 24-hour time', () => {
    expect(formatWhen(local(9, 5).toISOString())).toBe('15 Jun 2026, 09:05')
    expect(formatWhen(local(17, 30).toISOString())).toBe('15 Jun 2026, 17:30')
  })

  it('DSH-7 writes recent activity as Today, Yesterday, or the day with the year only when it differs', () => {
    const at = (year: number, month: number, day: number, hour: number, minute: number) =>
      new Date(year, month - 1, day, hour, minute).toISOString()
    expect(formatRecent(at(2026, 6, 15, 9, 12), '2026-06-15')).toBe('Today, 09:12')
    expect(formatRecent(at(2026, 6, 14, 16, 40), '2026-06-15')).toBe('Yesterday, 16:40')
    expect(formatRecent(at(2026, 6, 13, 11, 5), '2026-06-15')).toBe('13 Jun, 11:05')
    expect(formatRecent(at(2025, 12, 31, 23, 59), '2026-01-01')).toBe('Yesterday, 23:59')
    expect(formatRecent(at(2025, 12, 18, 11, 5), '2026-01-01')).toBe('18 Dec 2025, 11:05')
  })

  it('DET-5 fills a date-time field with the viewer’s own time, to the minute', () => {
    expect(toDateTimeInput(local(9, 5).toISOString())).toBe('2026-06-15T09:05')
    expect(toDateTimeInput(local(0, 0).toISOString())).toBe('2026-06-15T00:00')
  })

  it('DET-5 turns what the field holds back into a UTC timestamp', () => {
    expect(fromDateTimeInput('2026-06-15T09:05')).toBe(new Date(2026, 5, 15, 9, 5).toISOString().replace('.000Z', 'Z'))
    expect(fromDateTimeInput(toDateTimeInput(local(17, 30).toISOString()))).toBe(
      local(17, 30).toISOString().replace('.000Z', 'Z'),
    )
    expect(fromDateTimeInput('')).toBe('')
    expect(fromDateTimeInput('not a time')).toBe('')
  })
})
