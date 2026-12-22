import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { toast } from '../../lib/toast'
import { renderWithProviders } from '../../test/render'
import type { Contact, ContactDetail } from './api'
import { ContactForm } from './ContactForm'
import { ContactPage } from './ContactPage'
import { ContactsPage } from './ContactsPage'

const ana: Contact = {
  id: 10,
  organization_id: 1,
  organization_name: 'Harbour Logistics',
  name: 'Ana Silva',
  job_title: 'Buyer',
  email: 'ana@harbour.example',
  phone: '+44 20 7946 0000',
  status: 'customer',
  created_at: '2026-01-05T09:00:00Z',
  added_by: 'Sam Lee',
  updated_at: '2026-01-05T09:00:00Z',
}
const bo: Contact = {
  ...ana,
  id: 11,
  organization_id: 2,
  organization_name: 'Acme Ltd',
  name: 'Bo Chen',
  job_title: null,
  email: null,
  phone: null,
  status: 'lead',
}
const organizations = [
  { id: 1, name: 'Harbour Logistics' },
  { id: 2, name: 'Acme Ltd' },
]

const deal = { stage: 'proposal', value: 48000, probability: 40 }
const detail: ContactDetail = {
  ...ana,
  deals: [
    { ...deal, id: 5, name: 'Fleet tracking', close_date: '2026-05-01' },
    { ...deal, id: 6, name: 'Depot sensors', close_date: '2026-09-30' },
    { ...deal, id: 7, name: 'Route planner', close_date: null },
  ],
}
const bare: ContactDetail = { ...bo, deals: [] }

type Reply = { status?: number; body?: unknown }
type Sent = { key: string; body: unknown }

/** A `fetch` that answers by method and address. Anything not named answers with an empty list. */
function stubApi(replies: Record<string, Reply> = {}) {
  const routes: Record<string, Reply> = {
    'GET /api/contacts': { body: [ana, bo] },
    'GET /api/organizations': { body: organizations },
    ...replies,
  }
  const sent: Sent[] = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const method = init?.method ?? 'GET'
      const key = `${method} ${url}`
      if (method !== 'GET') sent.push({ key, body: init?.body ? JSON.parse(String(init.body)) : null })
      const { status = 200, body = method === 'GET' ? [] : {} } = routes[key] ?? {}
      return new Response(JSON.stringify(body), { status })
    }),
  )
  return { sent, routes }
}

afterEach(() => {
  toast.clear()
  vi.unstubAllGlobals()
})

const field = (name: string) => screen.getByLabelText(new RegExp(`^${name}`))
const dialog = () => screen.getByRole('dialog')
const rowNames = () =>
  screen
    .getAllByRole('row')
    .slice(1)
    .map((row) => within(row).getAllByRole('cell')[0].textContent)

function renderTable(route = '/contacts') {
  renderWithProviders(<ContactsPage />, { route })
  return userEvent.setup()
}

function renderRecord(route = '/contacts/10') {
  renderWithProviders(
    <Routes>
      <Route path="/contacts" element={<p>The contacts table</p>} />
      <Route path="/contacts/:id" element={<ContactPage />} />
    </Routes>,
    { route },
  )
  return userEvent.setup()
}

const impact = (id: number, activities: number, blocking: { id: number; name: string }[] = []) => ({
  [`GET /api/contacts/${id}/delete-impact`]: { body: { activities, blocking_deals: blocking } },
})

describe('ContactsPage', () => {
  it('TBL-1 lists each contact with a dash for what is missing', async () => {
    stubApi()
    renderTable()
    const row = await screen.findByRole('row', { name: /Bo Chen/ })
    expect(within(row).getAllByLabelText('None')).toHaveLength(3)
    expect(screen.getByRole('link', { name: 'ana@harbour.example' })).toHaveAttribute(
      'href',
      'mailto:ana@harbour.example',
    )
    expect(screen.getByRole('link', { name: 'Harbour Logistics' })).toHaveAttribute('href', '/organizations/1')
  })

  it('TBL-3 sorts by each column, with status in the order lead, qualified, customer', async () => {
    stubApi()
    const user = renderTable()
    await screen.findByRole('row', { name: /Bo Chen/ })
    expect(rowNames()).toEqual(['Ana Silva', 'Bo Chen'])
    const expected = {
      Organization: 'Bo Chen',
      'Job title': 'Ana Silva',
      Email: 'Ana Silva',
      Phone: 'Ana Silva',
      Status: 'Bo Chen',
    }
    for (const [heading, first] of Object.entries(expected)) {
      await user.click(screen.getByRole('button', { name: heading }))
      expect(rowNames()[0]).toBe(first)
    }
  })

  it('TBL-7 the status filter works together with the search', async () => {
    stubApi()
    const user = renderTable()
    await user.click(await screen.findByRole('radio', { name: /^Lead/ }))
    expect(rowNames()).toEqual(['Bo Chen'])
    await user.type(screen.getByRole('searchbox'), 'customer')
    expect(screen.getByText(/Nothing matches "customer"/)).toBeVisible()

    await user.click(screen.getByRole('button', { name: 'Clear search' }))
    await user.click(screen.getByRole('radio', { name: /^All/ }))
    expect(rowNames()).toEqual(['Ana Silva', 'Bo Chen'])
  })

  it('TBL-4 the filter comes from the address, and can be cleared when nothing matches', async () => {
    stubApi()
    const user = renderTable('/contacts?status=qualified')
    expect(await screen.findByText('Nothing matches the current filter.')).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Clear filter' }))
    expect(rowNames()).toEqual(['Ana Silva', 'Bo Chen'])
  })

  it('QUA-6 an empty table says so and offers to add the first one', async () => {
    stubApi({ 'GET /api/contacts': { body: [] } })
    const user = renderTable()
    await screen.findByText('No contacts yet')
    const [, fromEmptyState] = screen.getAllByRole('button', { name: 'Add contact' })
    await user.click(fromEmptyState)
    expect(within(dialog()).getByRole('heading', { name: 'Add contact' })).toBeVisible()
    await user.click(within(dialog()).getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('QUA-6 a server error shows a message and can be tried again', async () => {
    const { routes } = stubApi({ 'GET /api/contacts': { status: 500, body: {} } })
    const user = renderTable()
    expect(await screen.findByRole('alert')).toHaveTextContent('The request failed (500).')
    routes['GET /api/contacts'] = { body: [ana] }
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('row', { name: /Ana Silva/ })).toBeVisible()
  })

  it('TBL-9 adds from the header button and edits from a row, on the same page', async () => {
    stubApi()
    const user = renderTable()
    await screen.findByRole('row', { name: /Bo Chen/ })
    await user.click(screen.getByRole('button', { name: 'Add contact' }))
    expect(field('Name')).toHaveValue('')
    expect(field('Status')).toHaveValue('lead')
    await user.keyboard('{Escape}')

    await user.click(screen.getByRole('button', { name: 'Edit Bo Chen' }))
    expect(field('Name')).toHaveValue('Bo Chen')
    await waitFor(() => expect(field('Organization')).toHaveValue('2'))
    expect(field('Email')).toHaveValue('')
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('RUL-3 the delete dialog gives the count of activities, then deletes', async () => {
    const { sent } = stubApi(impact(10, 4))
    const user = renderTable()
    await user.click(await screen.findByRole('button', { name: 'Delete Ana Silva' }))
    expect(await screen.findByText("4 activities will also be deleted. This can't be undone.")).toBeVisible()
    await user.click(within(dialog()).getByRole('button', { name: 'Delete' }))
    expect(await screen.findByText('Contact deleted.')).toBeVisible()
    expect(sent.map((call) => call.key)).toEqual(['DELETE /api/contacts/10'])
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('RUL-3 a main contact cannot be deleted, and the dialog names the deals', async () => {
    stubApi(impact(10, 4, [{ id: 5, name: 'Fleet tracking' }]))
    const user = renderTable()
    await user.click(await screen.findByRole('button', { name: 'Delete Ana Silva' }))
    expect(await screen.findByText(/Ana Silva is the main contact on 1 deal: Fleet tracking\./)).toBeVisible()
    expect(within(dialog()).queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument()
    await user.click(within(dialog()).getByRole('button', { name: 'Close' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('RUL-3 a refused delete says why', async () => {
    stubApi({
      ...impact(11, 0),
      'DELETE /api/contacts/11': { status: 409, body: { detail: 'Bo Chen is now a main contact.' } },
    })
    const user = renderTable()
    await user.click(await screen.findByRole('button', { name: 'Delete Bo Chen' }))
    expect(await screen.findByText("This can't be undone.")).toBeVisible()
    await user.click(within(dialog()).getByRole('button', { name: 'Delete' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Bo Chen is now a main contact.')
  })

  it('QUA-6 the delete dialog shows the problem when the counts cannot be read', async () => {
    stubApi({ 'GET /api/contacts/10/delete-impact': { status: 500, body: {} } })
    const user = renderTable()
    await user.click(await screen.findByRole('button', { name: 'Delete Ana Silva' }))
    expect(await within(dialog()).findByText('The request failed (500).')).toBeVisible()
  })
})

describe('ContactPage', () => {
  const one = (body: ContactDetail) => ({ [`GET /api/contacts/${body.id}`]: { body } })

  it('DET-2 shows the details and the deals, and marks the late deal', async () => {
    stubApi(one(detail))
    renderRecord()
    expect(await screen.findByRole('heading', { name: 'Ana Silva' })).toBeVisible()
    expect(screen.getByText('Buyer, Harbour Logistics')).toBeVisible()
    expect(screen.getByRole('link', { name: 'ana@harbour.example' })).toBeVisible()
    expect(screen.getByText('+44 20 7946 0000')).toBeVisible()
    expect(screen.getByText('Main contact on 3 deals')).toBeVisible()
    expect(within(screen.getByRole('row', { name: /Fleet tracking/ })).getByText('Late')).toBeVisible()
    expect(within(screen.getByRole('row', { name: /Depot sensors/ })).queryByText('Late')).toBeNull()
  })

  it('AUTH-9 shows who added the contact, and on which day', async () => {
    stubApi(one({ ...detail, added_by: 'Sample data' }))
    renderRecord()
    expect(await screen.findByText(/^Added \d+ \w+ \d{4} by Sample data\.$/)).toBeVisible()
  })

  it('DET-2 says what is not set and that there are no deals', async () => {
    stubApi(one(bare))
    renderRecord('/contacts/11')
    expect(await screen.findByText('Not the main contact on any deal')).toBeVisible()
    expect(screen.getByText('No deals yet.')).toBeVisible()
    expect(screen.getAllByText('Not set')).toHaveLength(3)
  })

  it('DET-4 edits from the page', async () => {
    stubApi(one(detail))
    const user = renderRecord()
    await user.click(await screen.findByRole('button', { name: 'Edit' }))
    await waitFor(() => expect(field('Organization')).toHaveValue('1'))
    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(await screen.findByText('Contact saved.')).toBeVisible()
  })

  it('DET-4 deleting from the page returns to the table', async () => {
    stubApi({ ...one(bare), ...impact(11, 1) })
    const user = renderRecord('/contacts/11')
    await user.click(await screen.findByRole('button', { name: 'Delete' }))
    await screen.findByText("1 activity will also be deleted. This can't be undone.")
    await user.click(within(dialog()).getByRole('button', { name: 'Delete' }))
    expect(await screen.findByText('The contacts table')).toBeVisible()
  })

  it('QUA-6 an address that is not a number shows not found', () => {
    stubApi()
    renderRecord('/contacts/abc')
    expect(screen.getByRole('heading', { name: 'Contact not found' })).toBeVisible()
    expect(fetch).not.toHaveBeenCalled()
  })

  it('QUA-6 a missing record shows not found', async () => {
    stubApi({ 'GET /api/contacts/9': { status: 404, body: { detail: 'Not found.' } } })
    renderRecord('/contacts/9')
    expect(await screen.findByRole('heading', { name: 'Contact not found' })).toBeVisible()
  })

  it('QUA-6 shows that it is loading, then a server error that can be tried again', async () => {
    const { routes } = stubApi({ 'GET /api/contacts/10': { status: 500, body: {} } })
    const user = renderRecord()
    expect(screen.getByRole('status')).toHaveTextContent('Loading')
    expect(await screen.findByRole('alert')).toHaveTextContent('The request failed (500).')
    routes['GET /api/contacts/10'] = { body: detail }
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('heading', { name: 'Ana Silva' })).toBeVisible()
  })
})

describe('ContactForm', () => {
  async function renderForm(props: Partial<React.ComponentProps<typeof ContactForm>> = {}) {
    renderWithProviders(<ContactForm open onOpenChange={() => {}} {...props} />)
    await screen.findByRole('option', { name: 'Acme Ltd' })
    return userEvent.setup()
  }
  const save = () => screen.getByRole('button', { name: 'Save' })

  it('DET-1 adds a contact to the organization it was opened from', async () => {
    const { sent } = stubApi({ 'POST /api/contacts': { status: 201, body: ana } })
    const onSaved = vi.fn()
    const onOpenChange = vi.fn()
    const user = await renderForm({ organizationId: 2, onSaved, onOpenChange })
    await user.type(field('Name'), 'Ana Silva')
    await user.click(save())
    expect(await screen.findByText('Contact added.')).toBeVisible()
    expect(sent[0].body).toEqual({
      name: 'Ana Silva',
      organization_id: 2,
      job_title: null,
      email: null,
      phone: null,
      status: 'lead',
    })
    expect(onSaved).toHaveBeenCalledWith(ana)
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })

  it('TBL-9 shows each message next to its field and sends nothing', async () => {
    const { sent } = stubApi()
    const user = await renderForm()
    await user.click(save())
    expect(await screen.findByText('Enter a name.')).toBeVisible()
    expect(screen.getByText('Choose an organization.')).toBeVisible()
    expect(sent).toHaveLength(0)
  })

  it('TBL-9 shows a refusal from the server next to its field', async () => {
    stubApi({
      'PATCH /api/contacts/10': {
        status: 422,
        body: { detail: [{ loc: ['body', 'organization_id'], msg: 'That organization is gone.' }] },
      },
    })
    const user = await renderForm({ contact: ana })
    await user.click(save())
    expect(await screen.findByText('That organization is gone.')).toBeVisible()
    expect(field('Organization')).toHaveAttribute('aria-invalid', 'true')
  })

  it('RUL-9 a refused change of organization is explained next to the choice', async () => {
    const detailText = 'Ana Silva is the main contact on 1 deal. Change the main contact on that deal first.'
    stubApi({ 'PATCH /api/contacts/10': { status: 409, body: { detail: detailText } } })
    const user = await renderForm({ contact: ana })
    await user.selectOptions(field('Organization'), 'Acme Ltd')
    await user.click(save())
    expect(await screen.findByText(detailText)).toBeVisible()
    expect(field('Organization')).toHaveAttribute('aria-invalid', 'true')
  })

  it('QUA-6 a problem with no field shows on the form and goes with the next save', async () => {
    const { routes } = stubApi({ 'POST /api/contacts': { status: 422, body: { detail: 'Odd.' } } })
    const user = await renderForm({ organizationId: 1 })
    await user.type(field('Name'), 'Ana')
    await user.click(save())
    expect(await screen.findByRole('alert')).toHaveTextContent('Odd.')

    routes['POST /api/contacts'] = { status: 201, body: ana }
    await user.click(save())
    expect(await screen.findByText('Contact added.')).toBeVisible()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('TBL-9 opening the dialog again starts from the saved values with no old error', async () => {
    stubApi({ 'PATCH /api/contacts/11': { status: 500, body: {} } })
    const user = renderTable()
    await user.click(await screen.findByRole('button', { name: 'Edit Bo Chen' }))
    await user.clear(field('Name'))
    await user.type(field('Name'), 'Changed')
    await user.click(save())
    expect(await screen.findByRole('alert')).toHaveTextContent('The request failed (500).')

    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    await user.click(screen.getByRole('button', { name: 'Edit Bo Chen' }))
    expect(field('Name')).toHaveValue('Bo Chen')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})
