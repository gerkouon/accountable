import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { toast } from '../../lib/toast'
import { renderWithProviders } from '../../test/render'
import type { Organization, OrganizationDetail } from './api'
import { OrganizationForm } from './OrganizationForm'
import { OrganizationPage } from './OrganizationPage'
import { OrganizationsPage } from './OrganizationsPage'

const harbour: Organization = {
  id: 1,
  name: 'Harbour Logistics',
  website: 'harbour.example',
  industry: 'Logistics',
  notes: 'Pays on time.',
  created_at: '2026-01-05T09:00:00Z',
  added_by: 'Sam Lee',
  updated_at: '2026-01-05T09:00:00Z',
  contact_count: 2,
  open_deal_count: 1,
}
const acme: Organization = {
  ...harbour,
  id: 2,
  name: 'Acme Ltd',
  website: null,
  industry: null,
  notes: null,
  contact_count: 0,
  open_deal_count: 3,
}

const deal = { stage: 'proposal', value: 48000, probability: 40, contact_id: 10, contact_name: 'Ana Silva' }
const detail: OrganizationDetail = {
  ...harbour,
  contacts: [
    {
      id: 10,
      name: 'Ana Silva',
      job_title: 'Buyer',
      email: 'ana@harbour.example',
      phone: null,
      status: 'customer',
    },
    { id: 11, name: 'Bo Chen', job_title: null, email: null, phone: null, status: 'lead' },
  ],
  deals: [
    { ...deal, id: 5, name: 'Fleet tracking', close_date: '2026-05-01' },
    { ...deal, id: 6, name: 'Depot sensors', close_date: '2026-09-30' },
    { ...deal, id: 7, name: 'Route planner', close_date: null },
  ],
}
const bare: OrganizationDetail = { ...acme, contacts: [], deals: [] }

type Reply = { status?: number; body?: unknown }
type Sent = { key: string; body: unknown }

/** A `fetch` that answers by method and address. Anything not named answers with an empty list. */
function stubApi(replies: Record<string, Reply> = {}) {
  const routes: Record<string, Reply> = { 'GET /api/organizations': { body: [harbour, acme] }, ...replies }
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

function renderTable() {
  renderWithProviders(<OrganizationsPage />, { route: '/organizations' })
  return userEvent.setup()
}

function renderRecord(route = '/organizations/1') {
  renderWithProviders(
    <Routes>
      <Route path="/organizations" element={<p>The organizations table</p>} />
      <Route path="/organizations/:id" element={<OrganizationPage />} />
    </Routes>,
    { route },
  )
  return userEvent.setup()
}

describe('OrganizationsPage', () => {
  it('TBL-1 lists each organization with its counts and a dash for what is missing', async () => {
    stubApi()
    renderTable()
    const row = await screen.findByRole('row', { name: /Acme Ltd/ })
    expect(within(row).getAllByLabelText('None')).toHaveLength(2)
    expect(screen.getByRole('link', { name: 'harbour.example' })).toHaveAttribute('href', 'https://harbour.example')
    expect(screen.getByText('2 organizations')).toBeVisible()
  })

  it('TBL-3 sorts by each column', async () => {
    stubApi()
    const user = renderTable()
    await screen.findByRole('row', { name: /Acme Ltd/ })
    expect(rowNames()).toEqual(['Acme Ltd', 'Harbour Logistics'])
    // Empty values go last, and numbers sort by number.
    const expected = {
      Industry: 'Harbour Logistics',
      Website: 'Harbour Logistics',
      Contacts: 'Acme Ltd',
      'Open deals': 'Harbour Logistics',
    }
    for (const [heading, first] of Object.entries(expected)) {
      await user.click(screen.getByRole('button', { name: heading }))
      expect(rowNames()[0]).toBe(first)
    }
  })

  it('TBL-2 searches the name, industry and website', async () => {
    stubApi()
    const user = renderTable()
    await screen.findByRole('row', { name: /Acme Ltd/ })
    await user.type(screen.getByRole('searchbox'), 'logistics harbour.ex')
    expect(rowNames()).toEqual(['Harbour Logistics'])
    expect(screen.getByText('Showing 1 of 2')).toBeVisible()
  })

  it('QUA-6 an empty table says so and offers to add the first one', async () => {
    stubApi({ 'GET /api/organizations': { body: [] } })
    const user = renderTable()
    await screen.findByText('No organizations yet')
    const [, fromEmptyState] = screen.getAllByRole('button', { name: 'Add organization' })
    await user.click(fromEmptyState)
    expect(within(dialog()).getByRole('heading', { name: 'Add organization' })).toBeVisible()
    await user.click(within(dialog()).getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('QUA-6 a server error shows a message and can be tried again', async () => {
    const { routes } = stubApi({ 'GET /api/organizations': { status: 500, body: {} } })
    const user = renderTable()
    expect(await screen.findByRole('alert')).toHaveTextContent('The request failed (500).')
    routes['GET /api/organizations'] = { body: [harbour] }
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('row', { name: /Harbour Logistics/ })).toBeVisible()
  })

  it('TBL-9 adds from the header button and edits from a row, on the same page', async () => {
    stubApi()
    const user = renderTable()
    await screen.findByRole('row', { name: /Acme Ltd/ })
    await user.click(screen.getByRole('button', { name: 'Add organization' }))
    expect(field('Name')).toHaveValue('')
    await user.keyboard('{Escape}')

    await user.click(screen.getByRole('button', { name: 'Edit Harbour Logistics' }))
    expect(field('Name')).toHaveValue('Harbour Logistics')
    expect(field('Notes')).toHaveValue('Pays on time.')
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('RUL-1 the delete dialog gives the counts, then deletes', async () => {
    const { sent } = stubApi({
      'GET /api/organizations/1/delete-impact': { body: { contacts: 2, deals: 1, activities: 4 } },
    })
    const user = renderTable()
    await user.click(await screen.findByRole('button', { name: 'Delete Harbour Logistics' }))
    expect(
      await screen.findByText("2 contacts, 1 deal and 4 activities will also be deleted. This can't be undone."),
    ).toBeVisible()
    await user.click(within(dialog()).getByRole('button', { name: 'Delete' }))
    expect(await screen.findByText('Organization deleted.')).toBeVisible()
    expect(sent.map((call) => call.key)).toEqual(['DELETE /api/organizations/1'])
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('RUL-1 a refused delete says why and keeps the dialog open until cancelled', async () => {
    stubApi({
      'GET /api/organizations/2/delete-impact': { body: { contacts: 0, deals: 0, activities: 0 } },
      'DELETE /api/organizations/2': { status: 409, body: { detail: 'It is still in use.' } },
    })
    const user = renderTable()
    await user.click(await screen.findByRole('button', { name: 'Delete Acme Ltd' }))
    expect(await screen.findByText("This can't be undone.")).toBeVisible()
    await user.click(within(dialog()).getByRole('button', { name: 'Delete' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('It is still in use.')
    await user.click(within(dialog()).getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('QUA-6 the delete dialog shows the problem when the counts cannot be read', async () => {
    stubApi({ 'GET /api/organizations/1/delete-impact': { status: 500, body: {} } })
    const user = renderTable()
    await user.click(await screen.findByRole('button', { name: 'Delete Harbour Logistics' }))
    expect(await within(dialog()).findByText('The request failed (500).')).toBeVisible()
  })
})

describe('OrganizationPage', () => {
  const one = (body: OrganizationDetail) => ({ [`GET /api/organizations/${body.id}`]: { body } })

  it('DET-1 shows the details, contacts and deals, and marks the late deal', async () => {
    stubApi(one(detail))
    renderRecord()
    expect(await screen.findByRole('heading', { name: 'Harbour Logistics' })).toBeVisible()
    expect(screen.getByText('Pays on time.')).toBeVisible()
    expect(screen.getByText('Added 5 Jan 2026 by Sam Lee.')).toBeVisible()
    expect(screen.getByRole('link', { name: 'Ana Silva' })).toHaveAttribute('href', '/contacts/10')
    expect(screen.getByText('2 contacts')).toBeVisible()
    expect(screen.getByText('3 deals')).toBeVisible()
    expect(within(screen.getByRole('row', { name: /Fleet tracking/ })).getByText('Late')).toBeVisible()
    expect(within(screen.getByRole('row', { name: /Depot sensors/ })).queryByText('Late')).toBeNull()
  })

  it('DET-1 says what is not set and that there is nothing linked yet', async () => {
    stubApi(one(bare))
    renderRecord('/organizations/2')
    expect(await screen.findByText('No contacts yet.')).toBeVisible()
    expect(screen.getByText('No deals yet.')).toBeVisible()
    expect(screen.getAllByText('Not set')).toHaveLength(3)
  })

  it('DET-1 adds a contact or a deal for this organization', async () => {
    stubApi(one(detail))
    const user = renderRecord()
    await user.click(await screen.findByRole('button', { name: 'Add contact' }))
    await waitFor(() => expect(field('Organization')).toHaveValue('1'))
    await user.keyboard('{Escape}')

    await user.click(screen.getByRole('button', { name: 'Add deal' }))
    await waitFor(() => expect(field('Organization')).toHaveValue('1'))
  })

  it('DET-4 edits from the page', async () => {
    stubApi(one(detail))
    const user = renderRecord()
    await user.click(await screen.findByRole('button', { name: 'Edit' }))
    expect(field('Website')).toHaveValue('harbour.example')
    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(await screen.findByText('Organization saved.')).toBeVisible()
  })

  it('DET-4 deleting from the page returns to the table', async () => {
    stubApi({
      ...one(detail),
      'GET /api/organizations/1/delete-impact': { body: { contacts: 2, deals: 3, activities: 0 } },
    })
    const user = renderRecord()
    await user.click(await screen.findByRole('button', { name: 'Delete' }))
    await screen.findByText("2 contacts and 3 deals will also be deleted. This can't be undone.")
    await user.click(within(dialog()).getByRole('button', { name: 'Delete' }))
    expect(await screen.findByText('The organizations table')).toBeVisible()
  })

  it('QUA-6 an address that is not a number shows not found', () => {
    stubApi()
    renderRecord('/organizations/abc')
    expect(screen.getByRole('heading', { name: 'Organization not found' })).toBeVisible()
    expect(fetch).not.toHaveBeenCalled()
  })

  it('QUA-6 a missing record shows not found', async () => {
    stubApi({ 'GET /api/organizations/9': { status: 404, body: { detail: 'Not found.' } } })
    renderRecord('/organizations/9')
    expect(await screen.findByRole('heading', { name: 'Organization not found' })).toBeVisible()
  })

  it('QUA-6 shows that it is loading, then a server error that can be tried again', async () => {
    const { routes } = stubApi({ 'GET /api/organizations/1': { status: 500, body: {} } })
    const user = renderRecord()
    expect(screen.getByRole('status')).toHaveTextContent('Loading')
    expect(await screen.findByRole('alert')).toHaveTextContent('The request failed (500).')
    routes['GET /api/organizations/1'] = { body: detail }
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('heading', { name: 'Harbour Logistics' })).toBeVisible()
  })
})

describe('OrganizationForm', () => {
  function renderForm(props: Partial<React.ComponentProps<typeof OrganizationForm>> = {}) {
    renderWithProviders(<OrganizationForm open onOpenChange={() => {}} {...props} />)
    return userEvent.setup()
  }
  const save = () => screen.getByRole('button', { name: 'Save' })
  const refusal = (name: string, msg: string): Reply => ({
    status: 422,
    body: { detail: [{ loc: ['body', name], msg }] },
  })

  it('TBL-9 adds an organization with empty text sent as nothing', async () => {
    const { sent } = stubApi({ 'POST /api/organizations': { status: 201, body: harbour } })
    const onSaved = vi.fn()
    const onOpenChange = vi.fn()
    const user = renderForm({ onSaved, onOpenChange })
    await user.type(field('Name'), 'Harbour Logistics')
    await user.click(save())
    expect(await screen.findByText('Organization added.')).toBeVisible()
    expect(sent[0].body).toEqual({ name: 'Harbour Logistics', website: null, industry: null, notes: null })
    expect(onSaved).toHaveBeenCalledWith(harbour)
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })

  it('TBL-9 suggests each industry in use once', async () => {
    stubApi({
      'GET /api/organizations': { body: [harbour, acme, { ...harbour, id: 3 }, { ...acme, id: 4, industry: 'Food' }] },
    })
    renderForm()
    await waitFor(() => {
      // A datalist's options have no accessible role to ask for.
      const suggestions = [...document.querySelectorAll('datalist option')].map((option) =>
        option.getAttribute('value'),
      )
      expect(suggestions).toEqual(['Food', 'Logistics'])
    })
  })

  it('TBL-9 a missing name is shown next to the field and nothing is sent', async () => {
    const { sent } = stubApi()
    const user = renderForm()
    await user.click(save())
    expect(await screen.findByText('Enter a name.')).toBeVisible()
    expect(sent).toHaveLength(0)
  })

  it('TBL-9 shows a refusal from the server next to its field', async () => {
    stubApi({ 'POST /api/organizations': refusal('name', 'That name is taken.') })
    const user = renderForm()
    await user.type(field('Name'), 'Harbour')
    await user.click(save())
    expect(await screen.findByText('That name is taken.')).toBeVisible()
    expect(field('Name')).toHaveAttribute('aria-invalid', 'true')
  })

  it('QUA-6 a problem with no field shows on the form and goes with the next save', async () => {
    const { routes } = stubApi({ 'POST /api/organizations': refusal('other', 'Not a field of this form.') })
    const user = renderForm()
    await user.type(field('Name'), 'Harbour')
    await user.click(save())
    expect(await screen.findByRole('alert')).toHaveTextContent('The request failed (422).')

    routes['POST /api/organizations'] = { status: 201, body: harbour }
    await user.click(save())
    expect(await screen.findByText('Organization added.')).toBeVisible()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('TBL-9 opening the dialog again starts from the saved values with no old error', async () => {
    stubApi({ 'PATCH /api/organizations/1': { status: 500, body: {} } })
    const user = renderTable()
    await user.click(await screen.findByRole('button', { name: 'Edit Harbour Logistics' }))
    await user.clear(field('Name'))
    await user.type(field('Name'), 'Changed')
    await user.click(save())
    expect(await screen.findByRole('alert')).toHaveTextContent('The request failed (500).')

    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    await user.click(screen.getByRole('button', { name: 'Edit Harbour Logistics' }))
    expect(field('Name')).toHaveValue('Harbour Logistics')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})
