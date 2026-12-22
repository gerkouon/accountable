import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '../../test/render'
import type { TimelineEntry } from './api'
import { Timeline } from './Timeline'

const base: TimelineEntry = {
  id: 1,
  kind: 'call',
  description: 'Talked through the quote',
  occurred_at: '2026-06-10T12:05:00Z', // 14:05 for the team
  follow_up_date: null,
  follow_up_done: false,
  contact_id: 7,
  deal_id: null,
  deal_name: null,
  from_stage: null,
  to_stage: null,
  editable: true,
  created_at: '2026-06-10T12:05:00Z',
  added_by: 'Sam Lee',
}

const entries: TimelineEntry[] = [
  base,
  {
    ...base,
    id: 2,
    kind: 'stage_move',
    description: 'Moved from Proposal to Negotiation',
    contact_id: null,
    deal_id: 5,
    deal_name: 'Fleet tracking',
    from_stage: 'proposal',
    to_stage: 'negotiation',
    editable: false,
  },
  {
    ...base,
    id: 3,
    kind: 'became_customer',
    description: 'Became a customer when Fleet tracking was won',
    editable: false,
  },
  {
    ...base,
    id: 4,
    kind: 'email',
    description: 'Sent the revised quote',
    contact_id: null,
    deal_id: 5,
    deal_name: 'Fleet tracking',
  },
]

function show(props: Partial<React.ComponentProps<typeof Timeline>> = {}) {
  const handlers = { onEdit: vi.fn(), onDelete: vi.fn(), onDoneChange: vi.fn() }
  renderWithProviders(<Timeline entries={entries} today="2026-06-15" {...handlers} {...props} />)
  return handlers
}

const item = (text: string) => screen.getByText(text).closest('li')!

describe('Timeline', () => {
  it('DET-7 a note, call or email has an edit and a delete button', async () => {
    const user = userEvent.setup()
    const handlers = show()
    const row = within(item('Talked through the quote'))
    await user.click(row.getByRole('button', { name: 'Edit call of 10 Jun 2026' }))
    await user.click(row.getByRole('button', { name: 'Delete call of 10 Jun 2026' }))
    expect(handlers.onEdit).toHaveBeenCalledWith(base)
    expect(handlers.onDelete).toHaveBeenCalledWith(base)
  })

  it('DET-7 an entry the app wrote shows no edit and no delete', () => {
    show()
    for (const text of ['Moved from Proposal to Negotiation', 'Became a customer when Fleet tracking was won']) {
      expect(within(item(text)).queryByRole('button')).toBeNull()
    }
  })

  it('AUTH-9 each entry says who added it, and on which day', () => {
    show()
    expect(within(item('Talked through the quote')).getByText('Added 10 Jun 2026 by Sam Lee.')).toBeVisible()
    // An entry the app wrote belongs to the person whose change made it, so it says so too.
    expect(within(item('Moved from Proposal to Negotiation')).getByText(/^Added /)).toBeVisible()
  })

  it('DET-6 each entry shows its kind, its text and when it happened', () => {
    show()
    const row = within(item('Talked through the quote'))
    expect(row.getByText('Call')).toBeVisible()
    expect(row.getByText('10 Jun 2026, 14:05')).toBeVisible()
    expect(within(item('Moved from Proposal to Negotiation')).getByText('Stage change')).toBeVisible()
    expect(within(item('Became a customer when Fleet tracking was won')).getByText('New customer')).toBeVisible()
  })

  it('DET-6 on a contact’s page an entry from a deal names the deal and links to it', () => {
    show({ showDeal: true })
    const link = within(item('Sent the revised quote')).getByRole('link', { name: 'Fleet tracking' })
    expect(link).toHaveAttribute('href', '/deals/5')
    expect(
      within(item('Moved from Proposal to Negotiation')).getByRole('link', { name: 'Fleet tracking' }),
    ).toHaveAttribute('href', '/deals/5')
    // The contact's own entries name no deal.
    expect(within(item('Talked through the quote')).queryByRole('link')).toBeNull()
  })

  it('DET-6 on a deal’s own page the deal is not named again', () => {
    show({ showDeal: false })
    expect(screen.queryByRole('link', { name: 'Fleet tracking' })).toBeNull()
  })

  it('DET-6 shows the entries in the order given, and the timeline is a list', () => {
    show()
    const texts = within(screen.getByRole('list', { name: 'Timeline entries' }))
      .getAllByRole('listitem')
      .map((li) => li.textContent ?? '')
    expect(texts[0]).toContain('Talked through the quote')
    expect(texts[3]).toContain('Sent the revised quote')
  })

  it('DET-6 a follow-up shows its date, a due chip and a Done checkbox', async () => {
    const user = userEvent.setup()
    const handlers = show({
      entries: [
        { ...base, follow_up_date: '2026-06-06' },
        { ...base, id: 9, description: 'Later', follow_up_date: '2026-06-16' },
      ],
    })
    const overdue = within(item('Talked through the quote'))
    expect(overdue.getByText('6 Jun 2026')).toBeVisible()
    expect(overdue.getByText('9 days overdue')).toBeVisible()
    expect(within(item('Later')).getByText('Tomorrow')).toBeVisible()

    await user.click(overdue.getByRole('checkbox', { name: 'Mark done: follow-up on call of 10 Jun 2026' }))
    expect(handlers.onDoneChange).toHaveBeenCalledWith(expect.objectContaining({ id: 1 }), true)
  })

  it('DET-8 a follow-up that is done shows the checkbox ticked and no overdue chip', () => {
    show({ entries: [{ ...base, follow_up_date: '2026-06-06', follow_up_done: true }] })
    const row = within(item('Talked through the quote'))
    expect(row.getByRole('checkbox', { name: /Mark not done/ })).toBeChecked()
    expect(row.queryByText('9 days overdue')).toBeNull()
    expect(row.getByText('Done')).toBeVisible()
  })

  it('DET-6 an entry without a follow-up has no checkbox', () => {
    show()
    expect(screen.queryByRole('checkbox')).toBeNull()
  })

  it('QUA-6 an empty timeline says so', () => {
    show({ entries: [] })
    expect(screen.getByText('Nothing logged yet.')).toBeVisible()
    expect(screen.getByText('Log a note, call or email.')).toBeVisible()
    expect(screen.queryByRole('list', { name: 'Timeline entries' })).toBeNull()
  })
})
