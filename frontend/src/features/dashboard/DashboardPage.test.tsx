import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { toast } from '../../lib/toast'
import { renderWithProviders } from '../../test/render'
import { brokenResponse, json, stubApi } from '../../test/stubApi'
import type { Dashboard, Months } from './api'
import { DashboardPage } from './DashboardPage'

const monthKeys = (months: number) =>
  Array.from({ length: months }, (_, index) =>
    new Date(Date.UTC(2026, 5 - (months - 1 - index), 1)).toISOString().slice(0, 7),
  )

function dashboard(months: Months = 6, patch: Partial<Dashboard> = {}): Dashboard {
  return {
    months,
    tiles: {
      open_value: 640000,
      open_count: 22,
      expected_revenue: 221400,
      won_value: 412500,
      won_count: 9,
      overdue_follow_ups: 5,
      late_deals: 1,
    },
    // Revenue climbs, so June, the month in progress, is the highest and the latest.
    by_month: monthKeys(months).map((month, index) => ({
      month,
      revenue: (index + 1) * 10000,
      deals: (index % 3) + 1,
    })),
    pipeline: [
      { stage: 'new', name: 'New', deals: 2, value: 100000, expected: 5000 },
      { stage: 'qualified', name: 'Qualified', deals: 1, value: 300000, expected: 60000 },
      { stage: 'proposal', name: 'Proposal', deals: 0, value: 0, expected: 0 },
      { stage: 'negotiation', name: 'Negotiation', deals: 1, value: 100000, expected: 70000 },
    ],
    funnel: [
      { stage: 'new', name: 'New', deals: 10, value: 200000, carried_on: null },
      { stage: 'qualified', name: 'Qualified', deals: 5, value: 100000, carried_on: 50 },
      { stage: 'proposal', name: 'Proposal', deals: 0, value: 0, carried_on: 0 },
    ],
    lost: { deals: 1, value: 96000 },
    followups: [
      {
        id: 1,
        kind: 'email',
        description: 'Send the quote',
        follow_up_date: '2026-06-06',
        contact_id: 7,
        deal_id: null,
        subject: 'Sam Lee',
        organization: 'Acme Ltd',
        created_at: '2026-06-05T09:00:00Z',
        added_by: 'Sam Lee',
      },
      {
        id: 2,
        kind: 'stage_move',
        description: 'Check the move',
        follow_up_date: '2026-06-15',
        contact_id: null,
        deal_id: 5,
        subject: 'Fleet tracking',
        organization: 'Acme Ltd',
        created_at: '2026-06-05T09:00:00Z',
        added_by: 'Sam Lee',
      },
    ],
    recent: [
      {
        id: 11,
        kind: 'call',
        description: 'Talked about prices',
        occurred_at: '2026-06-15T07:12:00Z', // 09:12 for the team
        contact_id: 7,
        deal_id: null,
        subject: 'Sam Lee',
        organization: 'Acme Ltd',
        created_at: '2026-06-05T09:00:00Z',
        added_by: 'Sam Lee',
      },
      {
        id: 12,
        kind: 'stage_move',
        description: 'Moved from New to Qualified',
        occurred_at: '2026-06-14T14:40:00Z', // 16:40 for the team
        contact_id: null,
        deal_id: 5,
        subject: 'Fleet tracking',
        organization: 'Acme Ltd',
        created_at: '2026-06-05T09:00:00Z',
        added_by: 'Sam Lee',
      },
    ],
    ...patch,
  }
}

const emptyDashboard = () => {
  const full = dashboard()
  return dashboard(6, {
    tiles: { ...full.tiles, open_value: 0, open_count: 0, won_value: 0, won_count: 0, overdue_follow_ups: 1 },
    pipeline: full.pipeline.map((row) => ({ ...row, deals: 0, value: 0, expected: 0 })),
    funnel: [],
    followups: [],
    recent: [],
  })
}

const serve = (patch: Partial<Dashboard> = {}) =>
  stubApi(({ path }) => {
    const months = Number(new URLSearchParams(path.split('?')[1]).get('months')) as Months
    return json(dashboard(months, patch))
  })

/** jsdom lays nothing out, and a chart with no size draws nothing. */
beforeEach(() => {
  vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(800)
  vi.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(300)
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  toast.clear()
})

const tile = (name: string) => within(screen.getByRole('region', { name }))
const loaded = () => screen.findByRole('region', { name: 'Open pipeline' })

describe('DashboardPage', () => {
  it('DSH-1 starts at 6 months, and choosing another window asks for it', async () => {
    const calls = serve()
    const user = userEvent.setup()
    renderWithProviders(<DashboardPage />)
    await loaded()
    expect(screen.getByRole('radio', { name: '6 months' })).toBeChecked()
    expect(calls.map((call) => call.path)).toEqual(['/dashboard?months=6'])

    await user.click(screen.getByRole('radio', { name: '3 months' }))
    expect(await screen.findByRole('region', { name: 'Won, last 3 months' })).toBeInTheDocument()
    expect(calls.map((call) => call.path)).toContain('/dashboard?months=3')
  })

  it('DSH-2 shows the four figures with their captions', async () => {
    serve()
    renderWithProviders(<DashboardPage />)
    await loaded()
    expect(screen.getByRole('heading', { name: 'Dashboard' })).toBeInTheDocument()
    expect(screen.getByText('Monday 15 June 2026')).toBeInTheDocument()
    expect(tile('Open pipeline').getByText('640,000')).toBeInTheDocument()
    expect(tile('Open pipeline').getByText('22 open deals')).toBeInTheDocument()
    expect(tile('Expected revenue').getByText('221,400')).toBeInTheDocument()
    expect(tile('Expected revenue').getByText('Value times chance of close')).toBeInTheDocument()
    expect(tile('Won, last 6 months').getByText('412,500')).toBeInTheDocument()
    expect(tile('Won, last 6 months').getByText('9 deals')).toBeInTheDocument()
    const attention = screen.getByRole('region', { name: 'Needs attention' })
    expect(attention).toHaveTextContent('5overdue follow-ups')
    expect(attention).toHaveTextContent('1late deal')
  })

  it('QUA-6 shows a loading message until the figures arrive', () => {
    stubApi(() => new Promise<Response>(() => {}))
    renderWithProviders(<DashboardPage />)
    expect(screen.getByRole('status', { name: 'Loading the dashboard' })).toBeInTheDocument()
  })

  it('QUA-6 shows the server’s problem, and Try again fetches the figures', async () => {
    let working = false
    stubApi(() => (working ? json(dashboard()) : json({ detail: 'The database is busy.' }, 500)))
    const user = userEvent.setup()
    renderWithProviders(<DashboardPage />)
    expect(await screen.findByRole('alert')).toHaveTextContent('The database is busy.')
    working = true
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await loaded()).toBeInTheDocument()
  })

  it('DSH-3 draws revenue and deals by month, names every point, and gives screen readers the figures', async () => {
    serve()
    renderWithProviders(<DashboardPage />)
    await loaded()
    const line = within(screen.getByRole('group', { name: 'Line chart of revenue won by month' }))
    await waitFor(() => expect(line.getAllByText(/^USD [\d,]+$/, { selector: 'text, tspan' })).toHaveLength(6))
    expect(screen.getByText('in 6 months')).toBeInTheDocument()
    const revenue = within(screen.getByRole('table', { name: 'Revenue won by month' }))
    expect(revenue.getByRole('row', { name: 'June 2026 USD 60,000' })).toBeInTheDocument()
    const deals = within(screen.getByRole('table', { name: 'Deals won by month' }))
    expect(deals.getByRole('row', { name: 'June 2026 3' })).toBeInTheDocument()
  })

  it('DSH-3 over 12 months prints only the highest and latest values, and one-letter month names on the bars', async () => {
    serve()
    const user = userEvent.setup()
    renderWithProviders(<DashboardPage />)
    await loaded()
    await user.click(screen.getByRole('radio', { name: '12 months' }))
    await screen.findByText('in 12 months')
    const line = within(screen.getByRole('group', { name: 'Line chart of revenue won by month' }))
    await waitFor(() => expect(line.getAllByText(/^USD [\d,]+$/, { selector: 'text, tspan' })).toHaveLength(1))
    const bars = within(screen.getByRole('group', { name: 'Bar chart of deals won by month' }))
    await waitFor(() => expect(bars.getAllByText('J', { selector: 'tspan' }).length).toBeGreaterThan(1))
  })

  it.each([
    ['Line chart of revenue won by month', /USD 10,000 from 1 deal/],
    ['Bar chart of deals won by month', /1 deal won/],
  ])('DSH-3 %s shows a month’s value on focus, and says when the month is only partly over', async (name, first) => {
    serve()
    renderWithProviders(<DashboardPage />)
    await loaded()
    const chart = screen.getByRole('group', { name })
    const surface = await waitFor(() => {
      const found = chart.querySelector<SVGElement>('svg.recharts-surface[tabindex]')
      expect(found).not.toBeNull()
      return found!
    })

    fireEvent.focus(surface)
    await waitFor(() => expect(chart.querySelector('.recharts-tooltip-wrapper')).toHaveTextContent(first))
    expect(chart.querySelector('.recharts-tooltip-wrapper')).toHaveTextContent('January 2026')

    for (let step = 0; step < 5; step++) fireEvent.keyDown(surface, { key: 'ArrowRight' })
    await waitFor(() => expect(chart.querySelector('.recharts-tooltip-wrapper')).toHaveTextContent('June 2026, so far'))
  })

  it('DSH-4 splits the open value by stage, with each share and a table of the figures', async () => {
    serve()
    renderWithProviders(<DashboardPage />)
    await loaded()
    const bar = within(screen.getByRole('list', { name: 'Open value by stage' }))
    expect(bar.getByRole('listitem', { name: 'Qualified: USD 300,000, expected USD 60,000' })).toBeInTheDocument()
    expect(bar.getAllByRole('listitem')).toHaveLength(4)
    expect(screen.getByText('60%')).toBeInTheDocument()
    expect(screen.getByRole('row', { name: /Negotiation 1 USD 100,000 USD 70,000/ })).toBeInTheDocument()
  })

  it('DSH-5 lists the funnel with the share carried on from each stage, and the lost deals', async () => {
    serve()
    renderWithProviders(<DashboardPage />)
    await loaded()
    const rows = within(screen.getByRole('list', { name: 'Sales funnel' })).getAllByRole('listitem')
    expect(rows).toHaveLength(3)
    expect(rows[0]).toHaveTextContent('NewUSD 200,00010 deals')
    expect(rows[1]).toHaveTextContent('50%')
    expect(within(rows[1]).getByLabelText('50 percent carried on from the stage before')).toBeInTheDocument()
    expect(screen.getByText('Lost: USD 96,000 across 1 deal')).toBeInTheDocument()
  })

  it('AUTH-9 follow-ups and recent activity say who added each one', async () => {
    serve()
    renderWithProviders(<DashboardPage />)
    await loaded()
    for (const name of ['Follow-ups', 'Recent activity']) {
      const rows = within(screen.getByRole('list', { name })).getAllByRole('listitem')
      for (const row of rows) expect(within(row).getByText('Added 5 Jun 2026 by Sam Lee.')).toBeInTheDocument()
    }
  })

  it('DSH-6 lists follow-ups with a link to what each is about and how late it is', async () => {
    serve()
    renderWithProviders(<DashboardPage />)
    await loaded()
    const list = within(screen.getByRole('list', { name: 'Follow-ups' }))
    expect(list.getByRole('link', { name: 'Sam Lee' })).toHaveAttribute('href', '/contacts/7')
    expect(list.getByRole('link', { name: 'Fleet tracking' })).toHaveAttribute('href', '/deals/5')
    expect(list.getByText('9 days overdue')).toBeInTheDocument()
    expect(list.getByText('Today')).toBeInTheDocument()
  })

  it('DSH-7 lists recent activity with its kind, time and a link to the contact or deal', async () => {
    serve()
    renderWithProviders(<DashboardPage />)
    await loaded()
    const list = within(screen.getByRole('list', { name: 'Recent activity' }))
    const [call, move] = list.getAllByRole('listitem')
    expect(call).toHaveTextContent('Call: Talked about prices')
    expect(call).toHaveTextContent('Today, 09:12')
    expect(within(call).getByRole('link', { name: 'Sam Lee' })).toHaveAttribute('href', '/contacts/7')
    expect(move).toHaveTextContent('Yesterday, 16:40')
    expect(within(move).getByRole('link', { name: 'Fleet tracking' })).toHaveAttribute('href', '/deals/5')
  })

  it('QUA-6 gives each empty panel a plain message', async () => {
    stubApi(() => json(emptyDashboard()))
    renderWithProviders(<DashboardPage />)
    await loaded()
    expect(screen.getAllByText('No deals were won in these months.')).toHaveLength(2)
    expect(screen.getByText('No open deals.')).toBeInTheDocument()
    expect(screen.getByText('No follow-ups due.')).toBeInTheDocument()
    expect(screen.getByText('Nothing logged yet.')).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Needs attention' })).toHaveTextContent('1overdue follow-up')
  })

  it('DET-8 a follow-up can be ticked and unticked again', async () => {
    const calls = stubApi(({ method }) => (method === 'PATCH' ? json({}) : json(dashboard())))
    const user = userEvent.setup()
    renderWithProviders(<DashboardPage />)
    await loaded()
    await user.click(screen.getByRole('checkbox', { name: 'Mark done: Send the quote' }))
    await user.click(await screen.findByRole('checkbox', { name: 'Mark not done: Send the quote' }))
    expect(screen.getByRole('checkbox', { name: 'Mark done: Send the quote' })).not.toBeChecked()
    await waitFor(() =>
      expect(calls.filter((call) => call.method === 'PATCH').map((call) => call.body)).toEqual([
        { follow_up_done: true },
        { follow_up_done: false },
      ]),
    )
  })

  it('DET-8 a tick whose answer is lost is taken back, with a message', async () => {
    stubApi(({ method }) => (method === 'PATCH' ? brokenResponse() : json(dashboard())))
    const user = userEvent.setup()
    renderWithProviders(<DashboardPage />)
    await loaded()
    const box = screen.getByRole('checkbox', { name: 'Mark done: Send the quote' })
    await user.click(box)
    expect(await screen.findByText('The follow-up could not be saved. Try again.')).toBeInTheDocument()
    expect(box).not.toBeChecked()
  })
})
