import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { MetaProvider, useMetaQuery } from '../../api/meta'
import { toast } from '../../lib/toast'
import { TEST_META, renderWithProviders } from '../../test/render'
import { brokenResponse, json, stubApi, type Call } from '../../test/stubApi'
import type { TimelineEntry } from './api'
import { TimelinePanel } from './TimelinePanel'

const entry = (patch: Partial<TimelineEntry> = {}): TimelineEntry => ({
  id: 1,
  kind: 'call',
  description: 'First call',
  occurred_at: new Date(2026, 5, 10, 14, 5).toISOString(),
  follow_up_date: null,
  follow_up_done: false,
  contact_id: 7,
  deal_id: null,
  deal_name: null,
  from_stage: null,
  to_stage: null,
  editable: true,
  ...patch,
})

/** A server with one timeline. `change` answers everything that isn't a read. */
function serve(entries: TimelineEntry[] = [entry()], change: (call: Call) => Response | undefined = () => undefined) {
  return stubApi((call) => (call.method === 'GET' ? json(entries) : (change(call) ?? json({}))))
}

const panel = <TimelinePanel about={{ type: 'contact', id: 7 }} />
const field = (name: string) => screen.getByLabelText(new RegExp(`^${name}`))
const changes = (calls: Call[]) => calls.filter((call) => call.method !== 'GET')

afterEach(() => {
  vi.unstubAllGlobals()
  toast.clear()
})

describe('TimelinePanel', () => {
  it('QUA-6 shows a loading message while the timeline is on its way', () => {
    stubApi(() => new Promise<Response>(() => {}))
    renderWithProviders(panel)
    expect(screen.getByRole('status', { name: 'Loading the timeline' })).toBeInTheDocument()
    expect(screen.getByText('Newest first')).toBeInTheDocument()
  })

  it('QUA-6 shows the server’s problem, and Try again fetches the timeline', async () => {
    let working = false
    stubApi(() => (working ? json([entry()]) : json({ detail: 'The database is busy.' }, 500)))
    const user = userEvent.setup()
    renderWithProviders(panel)
    expect(await screen.findByRole('alert')).toHaveTextContent('The database is busy.')
    working = true
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('First call')).toBeInTheDocument()
    expect(screen.getByText('1 entry')).toBeInTheDocument()
  })

  it('DET-6 counts the entries, and names the deal an entry came from', async () => {
    serve([entry(), entry({ id: 2, contact_id: null, deal_id: 5, deal_name: 'Fleet tracking' })])
    renderWithProviders(<TimelinePanel about={{ type: 'contact', id: 7 }} showDeal />)
    expect(await screen.findByRole('link', { name: 'Fleet tracking' })).toHaveAttribute('href', '/deals/5')
    expect(screen.getByText('2 entries')).toBeInTheDocument()
  })

  it.each([
    ['2026-06-10', false, '5 days overdue'],
    ['2026-06-15', false, 'Today'],
    ['2026-06-16', false, 'Tomorrow'],
    ['2026-06-23', false, 'Tue 23 Jun'],
    ['2026-06-10', true, 'Done'],
  ])('DET-6 a follow-up on %s (done: %s) reads "%s"', async (follow_up_date, follow_up_done, label) => {
    serve([entry({ follow_up_date, follow_up_done })])
    renderWithProviders(panel)
    expect(await screen.findByText(label)).toBeInTheDocument()
  })

  it('DET-8 after a tick is saved, the checkbox follows the list again', async () => {
    const saved = entry({ follow_up_date: '2026-06-20' })
    serve([saved], (call) => {
      saved.follow_up_done = Boolean(call.body.follow_up_done)
      return undefined
    })
    const user = userEvent.setup()
    const { client } = renderWithProviders(panel)
    const box = await screen.findByRole('checkbox', { name: /10 Jun/ })
    await user.click(box)
    await waitFor(() => expect(box).toBeChecked())
    await waitFor(() => expect(client.isMutating() + client.isFetching()).toBe(0))

    saved.follow_up_done = false // changed somewhere else, such as on the dashboard
    await client.invalidateQueries()
    await waitFor(() => expect(box).not.toBeChecked())
  })

  it('DET-8 a tick whose answer is lost is taken back, with a message', async () => {
    serve([entry({ follow_up_date: '2026-06-20' })], () => brokenResponse())
    const user = userEvent.setup()
    renderWithProviders(panel)
    const box = await screen.findByRole('checkbox', { name: /10 Jun/ })
    await user.click(box)
    expect(await screen.findByText('The follow-up could not be saved. Try again.')).toBeInTheDocument()
    expect(box).not.toBeChecked()
  })

  it('DET-5 logs an activity, says so, and starts blank the next time', async () => {
    const calls = serve([])
    const user = userEvent.setup()
    renderWithProviders(panel)
    expect(await screen.findByText('Nothing logged yet.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Log activity' }))
    await user.type(field('Description'), 'Called')
    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(await screen.findByText('Activity logged.')).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(changes(calls)).toMatchObject([{ method: 'POST', path: '/contacts/7/activities' }])

    await user.click(screen.getByRole('button', { name: 'Log activity' }))
    expect(field('Description')).toHaveValue('')
  })

  it('DET-7 edits an entry from the timeline', async () => {
    const calls = serve()
    const user = userEvent.setup()
    renderWithProviders(panel)
    await user.click(await screen.findByRole('button', { name: 'Edit call of 10 Jun 2026' }))
    await user.clear(field('Description'))
    await user.type(field('Description'), 'Second call')
    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(await screen.findByText('Activity saved.')).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(changes(calls)).toMatchObject([
      { method: 'PATCH', path: '/activities/1', body: { description: 'Second call' } },
    ])
  })

  it('DET-5 a refusal that belongs to no field shows in the form, and is gone when the form is opened again', async () => {
    serve([], () => json({ detail: [{ loc: ['body', 'contact_id'], msg: 'No such contact.' }] }, 422))
    const user = userEvent.setup()
    renderWithProviders(panel)
    await user.click(await screen.findByRole('button', { name: 'Log activity' }))
    await user.type(field('Description'), 'Called')
    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('The request failed (422).')

    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    await user.click(screen.getByRole('button', { name: 'Log activity' }))
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('DET-7 deletes an activity after the person confirms', async () => {
    const calls = serve([entry()], () => new Response(null, { status: 204 }))
    const user = userEvent.setup()
    renderWithProviders(panel)
    await user.click(await screen.findByRole('button', { name: 'Delete call of 10 Jun 2026' }))
    const dialog = within(screen.getByRole('dialog', { name: 'Delete this activity?' }))
    expect(dialog.getByText("This can't be undone.")).toBeInTheDocument()
    expect(changes(calls)).toHaveLength(0)

    await user.click(dialog.getByRole('button', { name: 'Delete' }))
    expect(await screen.findByText('Activity deleted.')).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(changes(calls)).toMatchObject([{ method: 'DELETE', path: '/activities/1' }])
  })

  it.each([
    ['refused', () => json({ detail: 'That entry is gone.' }, 404), 'That entry is gone.'],
    ['cut off', brokenResponse, 'The activity could not be deleted. Try again.'],
  ])('DET-7 a delete that is %s says so in the dialog, and Cancel clears it', async (_name, reply, message) => {
    serve([entry()], reply)
    const user = userEvent.setup()
    renderWithProviders(panel)
    await user.click(await screen.findByRole('button', { name: 'Delete call of 10 Jun 2026' }))
    await user.click(screen.getByRole('button', { name: 'Delete' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(message)

    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Delete call of 10 Jun 2026' }))
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('DET-5 gives a new activity the server’s newest time until the person sets one, and never clears what is typed', async () => {
    let now = TEST_META.now
    stubApi((call) => (call.path === '/meta' ? json({ ...TEST_META, now }) : json([])))
    function LiveMeta() {
      const { data } = useMetaQuery()
      return data ? <MetaProvider meta={data}>{panel}</MetaProvider> : null
    }
    const localTime = (timestamp: string) => {
      const date = new Date(timestamp)
      const pad = (n: number) => String(n).padStart(2, '0')
      return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
    }
    const user = userEvent.setup()
    const { client } = renderWithProviders(<LiveMeta />)
    await user.click(await screen.findByRole('button', { name: 'Log activity' }))
    await user.type(field('Description'), 'Called')

    now = '2026-06-15T11:45:00Z'
    await client.refetchQueries({ queryKey: ['meta'] })
    await waitFor(() => expect(field('When')).toHaveValue(localTime(now)))
    expect(field('Description')).toHaveValue('Called')

    await user.clear(field('When'))
    await user.type(field('When'), '2026-06-01T08:00')
    now = '2026-06-15T12:00:00Z'
    await client.refetchQueries({ queryKey: ['meta'] })
    await waitFor(() => expect(client.isFetching()).toBe(0))
    expect(field('When')).toHaveValue('2026-06-01T08:00')
    expect(field('Description')).toHaveValue('Called')
  })
})
