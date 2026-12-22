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
  setTeamTimeZone,
  teamDate,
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

  it('DET-6 and RUN-8 writes times on a 24-hour clock, in the team’s time zone', () => {
    expect(formatTime('2026-06-15T07:05:00Z')).toBe('09:05')
    expect(formatTime('2026-06-15T15:30:00Z')).toBe('17:30')
    expect(formatTime('2026-06-14T22:00:00Z')).toBe('00:00')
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

describe('lib/format: date and time fields, in the team’s time zone', () => {
  // The tests run in New York (vite.config.ts) and the team is in Berlin, so nothing here can come from this computer.
  it('RUN-8 the tests are not run in the team’s own zone', () => {
    expect(new Date('2026-06-15T12:00:00Z').getHours()).toBe(8)
  })

  it('DET-6 writes when something happened as a date and a 24-hour time', () => {
    expect(formatWhen('2026-06-15T07:05:00Z')).toBe('15 Jun 2026, 09:05')
    expect(formatWhen('2026-06-15T22:30:00Z')).toBe('16 Jun 2026, 00:30')
    expect(teamDate('2026-12-31T23:00:00Z')).toBe('2027-01-01')
  })

  it('DSH-7 writes recent activity as Today, Yesterday, or the day with the year only when it differs', () => {
    expect(formatRecent('2026-06-15T07:12:00Z', '2026-06-15')).toBe('Today, 09:12')
    expect(formatRecent('2026-06-14T14:40:00Z', '2026-06-15')).toBe('Yesterday, 16:40')
    expect(formatRecent('2026-06-13T09:05:00Z', '2026-06-15')).toBe('13 Jun, 11:05')
    expect(formatRecent('2025-12-31T22:59:00Z', '2026-01-01')).toBe('Yesterday, 23:59')
    expect(formatRecent('2025-12-18T10:05:00Z', '2026-01-01')).toBe('18 Dec 2025, 11:05')
  })

  it('DET-5 and RUN-8 fills a date-time field with the team’s time, to the minute', () => {
    expect(toDateTimeInput('2026-06-15T07:05:42Z')).toBe('2026-06-15T09:05')
    expect(toDateTimeInput('2026-06-14T22:00:00Z')).toBe('2026-06-15T00:00')
  })

  it('DET-5 and RUN-8 turns what the field holds, the team’s time, back into a UTC timestamp', () => {
    expect(fromDateTimeInput('2026-06-15T09:05')).toBe('2026-06-15T07:05:00Z')
    expect(fromDateTimeInput('2026-12-15T09:05')).toBe('2026-12-15T08:05:00Z')
    expect(fromDateTimeInput('')).toBe('')
    expect(fromDateTimeInput('not a time')).toBe('')
    expect(fromDateTimeInput('2026-99-99T09:05')).toBe('')
  })

  it.each([
    // The clocks go forward at 02:00 on 29 March 2026, and back at 03:00 on 25 October.
    ['the last minute of winter time', '2026-03-29T01:59', '2026-03-29T00:59:00Z', '2026-03-29T01:59'],
    ['an hour that never happens', '2026-03-29T02:30', '2026-03-29T01:30:00Z', '2026-03-29T03:30'],
    ['the first minute of summer time', '2026-03-29T03:00', '2026-03-29T01:00:00Z', '2026-03-29T03:00'],
    ['before the hour that happens twice', '2026-10-25T01:59', '2026-10-24T23:59:00Z', '2026-10-25T01:59'],
    ['an hour that happens twice', '2026-10-25T02:30', '2026-10-25T00:30:00Z', '2026-10-25T02:30'],
    ['after it', '2026-10-25T03:00', '2026-10-25T02:00:00Z', '2026-10-25T03:00'],
  ])('RUN-8 gets the clock changes right: %s', (_, entered, utc, shown) => {
    expect(fromDateTimeInput(entered)).toBe(utc)
    expect(toDateTimeInput(utc)).toBe(shown)
  })

  it('RUN-8 follows the zone the server names', () => {
    setTeamTimeZone('Asia/Tokyo')
    expect(formatWhen('2026-06-15T22:30:00Z')).toBe('16 Jun 2026, 07:30')
    expect(fromDateTimeInput('2026-06-16T07:30')).toBe('2026-06-15T22:30:00Z')
    setTeamTimeZone('Europe/Berlin')
  })
})
