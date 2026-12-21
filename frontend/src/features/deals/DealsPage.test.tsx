import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { toast } from '../../lib/toast'
import { renderWithProviders } from '../../test/render'
import { DealsPage } from './DealsPage'
import { makeDeal, stubServer } from './testing'

const late = makeDeal({ id: 1, name: 'Late one', stage: 'new', close_date: '2026-06-01', value: 100 })
const won = makeDeal({
  id: 2,
  name: 'Won one',
  stage: 'won',
  close_date: '2026-05-01',
  value: 900,
  probability: 100,
  organization_name: 'Harbour',
  contact_name: 'Sam Lee',
})
const undated = makeDeal({ id: 3, name: 'Undated one', stage: 'qualified', close_date: null, value: 500 })

const lists = {
  'GET /api/deals': { body: [late, won, undated] },
  'GET /api/organizations': { body: [{ id: 1, name: 'Acme Ltd' }] },
  'GET /api/contacts': { body: [{ id: 10, organization_id: 1, name: 'Ana Silva' }] },
}

const rowOf = (name: string) => screen.getByRole('row', { name: new RegExp(name) })
const names = () =>
  screen
    .getAllByRole('row')
    .slice(1)
    .map((row) => within(row).getAllByRole('link')[0].textContent)

async function open() {
  const user = userEvent.setup()
  renderWithProviders(<DealsPage />, { route: '/deals' })
  await screen.findByRole('link', { name: 'Late one' })
  return user
}

afterEach(() => {
  toast.clear()
  vi.unstubAllGlobals()
})

describe('DealsPage', () => {
  it('TBL-1 shows each deal with its links, the count and an add button', async () => {
    stubServer(lists)
    await open()
    expect(screen.getByText('3 deals')).toBeVisible()
    const row = within(rowOf('Won one'))
    expect(row.getByRole('link', { name: 'Won one' })).toHaveAttribute('href', '/deals/2')
    expect(row.getByRole('link', { name: 'Harbour' })).toHaveAttribute('href', '/organizations/1')
    expect(row.getByRole('link', { name: 'Sam Lee' })).toHaveAttribute('href', '/contacts/10')
    expect(row.getByText('100%')).toBeVisible()
    expect(screen.getByRole('button', { name: 'Add deal' })).toBeVisible()
  })

  it('TBL-8 marks only an open deal past its close date as late, and dashes a missing date', async () => {
    stubServer(lists)
    await open()
    expect(within(rowOf('Late one')).getByText('Late')).toBeVisible()
    expect(within(rowOf('Won one')).queryByText('Late')).not.toBeInTheDocument()
    expect(within(rowOf('Undated one')).getByLabelText('None')).toBeInTheDocument()
  })

  it('TBL-3 starts on the soonest close date with empty ones last, and sorts stage in pipeline order', async () => {
    stubServer(lists)
    const user = await open()
    expect(names()).toEqual(['Won one', 'Late one', 'Undated one'])
    await user.click(screen.getByRole('button', { name: 'Stage' }))
    expect(names()).toEqual(['Late one', 'Undated one', 'Won one'])
    await user.click(screen.getByRole('button', { name: 'Value' }))
    expect(names()).toEqual(['Late one', 'Undated one', 'Won one'])
    await user.click(screen.getByRole('button', { name: 'Name' }))
    expect(names()).toEqual(['Late one', 'Undated one', 'Won one'])
    await user.click(screen.getByRole('button', { name: 'Organization' }))
    expect(names()[2]).toBe('Won one')
    await user.click(screen.getByRole('button', { name: 'Main contact' }))
    expect(names()[2]).toBe('Won one')
    await user.click(screen.getByRole('button', { name: 'Probability' }))
    expect(names()[2]).toBe('Won one')
  })

  it('TBL-2 finds a deal by its organization, contact, stage or close date', async () => {
    stubServer(lists)
    const user = await open()
    const search = screen.getByRole('searchbox', { name: 'Search deals' })
    for (const query of ['harbour', 'sam lee', 'won', '1 may 2026']) {
      await user.clear(search)
      await user.type(search, query)
      expect(names()).toEqual(['Won one'])
    }
    await user.clear(search)
    await user.type(search, 'qualified')
    expect(names()).toEqual(['Undated one'])
  })

  it('TBL-9 opens the add dialog from the page, and the edit dialog from a row', async () => {
    stubServer(lists)
    const user = await open()
    await user.click(screen.getByRole('button', { name: 'Add deal' }))
    expect(screen.getByRole('dialog', { name: 'Add deal' })).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

    await user.click(screen.getByRole('button', { name: 'Edit Late one' }))
    expect(screen.getByRole('dialog', { name: 'Edit Late one' })).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('RUL-2 deletes a deal from its row after asking', async () => {
    const requests = stubServer({
      ...lists,
      'GET /api/deals/1/delete-impact': { body: { activities: 2 } },
      'DELETE /api/deals/1': { status: 204 },
    })
    const user = await open()
    await user.click(screen.getByRole('button', { name: 'Delete Late one' }))
    expect(await screen.findByText("2 activities will also be deleted. This can't be undone.")).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Delete' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(requests).toContainEqual({ method: 'DELETE', url: '/api/deals/1', body: undefined })
  })

  it('QUA-6 says what to do when there are no deals', async () => {
    stubServer({ ...lists, 'GET /api/deals': { body: [] } })
    const user = userEvent.setup()
    renderWithProviders(<DealsPage />)
    expect(await screen.findByText('No deals yet')).toBeVisible()
    const [, emptyButton] = screen.getAllByRole('button', { name: 'Add deal' })
    await user.click(emptyButton)
    expect(screen.getByRole('dialog', { name: 'Add deal' })).toBeVisible()
  })

  it('QUA-6 shows a server error with a way to try again', async () => {
    const routes: Parameters<typeof stubServer>[0] = {
      ...lists,
      'GET /api/deals': { status: 500, body: { detail: 'The database is busy.' } },
    }
    stubServer(routes)
    const user = userEvent.setup()
    renderWithProviders(<DealsPage />)
    expect(await screen.findByText('The database is busy.')).toBeVisible()
    routes['GET /api/deals'] = lists['GET /api/deals']
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('link', { name: 'Late one' })).toBeVisible()
  })
})
