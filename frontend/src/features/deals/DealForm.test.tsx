import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '../../test/render'
import type { Deal } from './api'
import { DealForm } from './DealForm'

const organizations = [
  { id: 1, name: 'Acme Ltd' },
  { id: 2, name: 'Harbour Logistics' },
  { id: 3, name: 'Empty Co' },
]
const contacts = [
  { id: 10, organization_id: 1, name: 'Ana Silva' },
  { id: 11, organization_id: 1, name: 'Bo Chen' },
  { id: 20, organization_id: 2, name: 'Sam Lee' },
]

const deal: Deal = {
  id: 5,
  organization_id: 1,
  organization_name: 'Acme Ltd',
  contact_id: 10,
  contact_name: 'Ana Silva',
  name: 'Fleet tracking',
  stage: 'proposal',
  value: 48000,
  probability: 40,
  close_date: '2026-09-30',
  position: 0,
  created_at: '2026-01-05T09:00:00Z',
  added_by: 'Sam Lee',
  updated_at: '2026-01-05T09:00:00Z',
}

type Sent = { method: string; url: string; body: Record<string, unknown> | null }

/** A `fetch` that answers the lists the form reads, and records what it was asked to save. */
function stubApi(reply?: (sent: Sent) => Response | undefined) {
  const sent: Sent[] = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const call: Sent = { method: init?.method ?? 'GET', url, body: init?.body ? JSON.parse(String(init.body)) : null }
      if (call.method === 'GET') {
        const lists: Record<string, unknown> = { '/api/organizations': organizations, '/api/contacts': contacts }
        return new Response(JSON.stringify(lists[url] ?? []), { status: 200 })
      }
      sent.push(call)
      return (
        reply?.(call) ??
        new Response(JSON.stringify({ ...deal, ...call.body }), { status: call.method === 'POST' ? 201 : 200 })
      )
    }),
  )
  return sent
}

const field = (name: string) => screen.getByLabelText(new RegExp(`^${name}`))

async function open(props: Partial<React.ComponentProps<typeof DealForm>> = {}) {
  const user = userEvent.setup()
  renderWithProviders(<DealForm open onOpenChange={() => {}} {...props} />)
  // The organizations arrive after the first render.
  await screen.findByRole('option', { name: 'Harbour Logistics' })
  return user
}

beforeEach(() => stubApi())
afterEach(() => vi.unstubAllGlobals())

describe('DealForm', () => {
  it('PIP-6 starts at New with its usual probability and no close date', async () => {
    await open()
    expect(field('Stage')).toHaveValue('new')
    expect(field('Probability')).toHaveValue(5)
    expect(field('Close date')).toHaveValue('')
  })

  it('RUL-6 changing the stage fills in the stage’s usual probability', async () => {
    const user = await open({ deal })
    expect(field('Probability')).toHaveValue(40)
    await user.selectOptions(field('Stage'), 'negotiation')
    expect(field('Probability')).toHaveValue(70)
    expect(field('Close date')).toHaveValue('2026-09-30') // an open stage leaves the date alone
  })

  it('RUL-6 choosing Won or Lost fills in today as the close date, and the person can change both', async () => {
    const user = await open({ deal })
    await user.selectOptions(field('Stage'), 'won')
    expect(field('Probability')).toHaveValue(100)
    expect(field('Close date')).toHaveValue('2026-06-15')

    await user.selectOptions(field('Stage'), 'lost')
    expect(field('Probability')).toHaveValue(0)
    expect(field('Close date')).toHaveValue('2026-06-15')

    await user.clear(field('Probability'))
    await user.type(field('Probability'), '10')
    expect(field('Probability')).toHaveValue(10)
  })

  it('TBL-9 what the form shows is what gets saved', async () => {
    const sent = stubApi()
    const user = await open({ deal })
    await user.selectOptions(field('Stage'), 'won')
    await user.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(sent).toHaveLength(1))
    expect(sent[0]).toMatchObject({
      method: 'PATCH',
      url: '/api/deals/5',
      body: {
        stage: 'won',
        probability: 100,
        close_date: '2026-06-15',
        organization_id: 1,
        contact_id: 10,
        value: 48000,
      },
    })
  })

  it('RUL-9 the contact choice is off until an organization is chosen, and lists only that organization’s contacts', async () => {
    const user = await open()
    expect(field('Main contact')).toBeDisabled()

    await user.selectOptions(field('Organization'), 'Acme Ltd')
    expect(field('Main contact')).toBeEnabled()
    const options = within(field('Main contact'))
      .getAllByRole('option')
      .map((option) => option.textContent)
    expect(options).toEqual(['Choose a contact', 'Ana Silva', 'Bo Chen'])
  })

  it('RUL-9 changing the organization clears the contact', async () => {
    const user = await open({ deal })
    expect(field('Main contact')).toHaveValue('10')
    await user.selectOptions(field('Organization'), 'Harbour Logistics')
    expect(field('Main contact')).toHaveValue('')
    expect(
      within(field('Main contact'))
        .getAllByRole('option')
        .map((option) => option.textContent),
    ).toEqual(['Choose a contact', 'Sam Lee'])
  })

  it('RUL-9 an organization with no contacts says so, with a link to add one', async () => {
    const user = await open()
    await user.selectOptions(field('Organization'), 'Empty Co')
    expect(screen.getByText(/This organization has no contacts yet\./)).toBeVisible()
    const link = screen.getByRole('link', { name: 'Add a contact first.' })
    expect(link).toHaveAttribute('href', '/organizations/3')
  })

  it('TBL-9 shows each message next to its field and saves nothing', async () => {
    const sent = stubApi()
    const user = await open()
    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(await screen.findByText('Enter a name.')).toBeVisible()
    expect(screen.getByText('Choose an organization.')).toBeVisible()
    expect(screen.getByText('Enter a value of 0 or more.')).toBeVisible()
    expect(sent).toHaveLength(0)
    expect(field('Name')).toHaveAttribute('aria-invalid', 'true')
  })

  it('TBL-9 shows a refusal from the server next to its field', async () => {
    stubApi(
      () =>
        new Response(
          JSON.stringify({
            detail: [
              {
                type: 'value_error',
                loc: ['body', 'contact_id'],
                msg: 'Choose a contact who works at this organization.',
              },
            ],
          }),
          {
            status: 422,
          },
        ),
    )
    const user = await open({ deal })
    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(await screen.findByText('Choose a contact who works at this organization.')).toBeVisible()
    expect(field('Main contact')).toHaveAttribute('aria-invalid', 'true')
  })

  it('PIP-6 a new deal can start at the stage of a pipeline column and takes that stage’s values', async () => {
    await open({ stage: 'won', organizationId: 2 })
    expect(field('Stage')).toHaveValue('won')
    expect(field('Probability')).toHaveValue(100)
    expect(field('Close date')).toHaveValue('2026-06-15')
    expect(field('Organization')).toHaveValue('2')
  })

  it('DET-1 starts with the organization of the page it was opened from', async () => {
    await open({ organizationId: 1 })
    expect(field('Organization')).toHaveValue('1')
    expect(field('Main contact')).toBeEnabled()
  })

  it('TBL-9 saves a new deal, says so, closes and hands the deal back', async () => {
    const sent = stubApi()
    const onOpenChange = vi.fn()
    const onSaved = vi.fn()
    const user = await open({ organizationId: 1, onOpenChange, onSaved })
    await user.type(field('Name'), 'Route planning')
    await user.selectOptions(field('Main contact'), 'Bo Chen')
    await user.type(field('Value'), '1200')
    await user.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false))
    expect(sent[0]).toMatchObject({ method: 'POST', url: '/api/deals', body: { contact_id: 11, close_date: null } })
    expect(onSaved).toHaveBeenCalledWith(expect.objectContaining({ name: 'Route planning' }))
  })

  it('TBL-9 shows a server failure in the form, and forgets it when the dialog is opened again', async () => {
    stubApi(() => new Response(JSON.stringify({ detail: 'The database is busy.' }), { status: 500 }))
    function Reopenable() {
      const [isOpen, setOpen] = useState(true)
      return (
        <>
          <button type="button" onClick={() => setOpen(true)}>
            Reopen
          </button>
          <DealForm open={isOpen} onOpenChange={setOpen} deal={deal} />
        </>
      )
    }
    const user = userEvent.setup()
    renderWithProviders(<Reopenable />)
    await screen.findByRole('option', { name: 'Harbour Logistics' })
    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('The database is busy.')

    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    await user.click(screen.getByRole('button', { name: 'Reopen' }))
    expect(screen.getByRole('dialog')).toBeVisible()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('TBL-9 reports a refusal that names no field of the form', async () => {
    stubApi(
      () =>
        new Response(JSON.stringify({ detail: [{ loc: ['body', 'position'], msg: 'Not that.' }] }), { status: 422 }),
    )
    const user = await open({ deal })
    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('The request failed (422).')
  })
})
