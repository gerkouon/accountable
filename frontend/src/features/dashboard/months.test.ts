import { describe, expect, it } from 'vitest'
import { nameMonths } from './months'

describe('dashboard/months', () => {
  it('DSH-3 names the server’s months, and marks the one in progress', () => {
    const [may, june] = nameMonths(
      [
        { month: '2026-05', revenue: 1, deals: 1 },
        { month: '2026-06', revenue: 2, deals: 1 },
      ],
      '2026-06-15',
    )
    expect(may).toMatchObject({ label: 'May', initial: 'M', long: 'May 2026', partial: false })
    expect(june).toMatchObject({ label: 'Jun', long: 'June 2026', partial: true })
  })

  it('DSH-3 still shows a month the browser did not expect, under the server’s name for it', () => {
    const [old] = nameMonths([{ month: '2020-01', revenue: 1, deals: 1 }], '2026-06-15')
    expect(old).toMatchObject({ label: '2020-01', initial: '01', long: '2020-01', partial: false })
  })
})
