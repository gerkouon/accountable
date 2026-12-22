import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { toast } from '../../lib/toast'
import { renderWithProviders } from '../../test/render'
import { DealPage } from './DealPage'
import { makeDeal, stubServer } from './testing'

const deal = makeDeal({ close_date: '2026-06-01' })

const routes = {
  'GET /api/deals/5': { body: deal },
  'GET /api/deals/5/timeline': { body: [] },
  'GET /api/organizations': { body: [{ id: 1, name: 'Acme Ltd' }] },
  'GET /api/contacts': { body: [{ id: 10, organization_id: 1, name: 'Ana Silva' }] },
  'GET /api/deals/5/delete-impact': { body: { activities: 0 } },
  'DELETE /api/deals/5': { status: 204 },
}

function open(route = '/deals/5') {
  const user = userEvent.setup()
  renderWithProviders(
    <Routes>
      <Route path="/deals" element={<p>The deals table</p>} />
      <Route path="/deals/:id" element={<DealPage />} />
    </Routes>,
    { route },
  )
  return user
}

afterEach(() => {
  toast.clear()
  vi.unstubAllGlobals()
})

describe('DealPage', () => {
  it('DET-3 shows the details, with a Late chip on an open deal past its close date', async () => {
    stubServer(routes)
    open()
    expect(await screen.findByRole('heading', { name: 'Fleet tracking' })).toBeVisible()
    expect(screen.getByRole('link', { name: 'Acme Ltd' })).toHaveAttribute('href', '/organizations/1')
    expect(screen.getByRole('link', { name: 'Ana Silva' })).toHaveAttribute('href', '/contacts/10')
    expect(screen.getByText('Proposal')).toBeVisible()
    expect(screen.getByText('40%')).toBeVisible()
    expect(screen.getByText('Late')).toBeVisible()
    expect(screen.getByText('Added 5 Jan 2026 by Sam Lee.')).toBeVisible()
  })

  it('DET-4 opens the edit dialog on the same page', async () => {
    stubServer(routes)
    const user = open()
    await user.click(await screen.findByRole('button', { name: 'Edit' }))
    expect(screen.getByRole('dialog', { name: 'Edit Fleet tracking' })).toBeVisible()
  })

  it('DET-4 returns to the deals table after deleting', async () => {
    stubServer(routes)
    const user = open()
    await user.click(await screen.findByRole('button', { name: 'Delete' }))
    await screen.findByText("This can't be undone.")
    await user.click(screen.getByRole('button', { name: 'Delete' }))
    expect(await screen.findByText('The deals table')).toBeVisible()
  })

  it('DET-4 closes the delete dialog and stays on the page on Cancel', async () => {
    stubServer(routes)
    const user = open()
    await user.click(await screen.findByRole('button', { name: 'Delete' }))
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(screen.getByRole('heading', { name: 'Fleet tracking' })).toBeVisible()
  })

  it('QUA-5 says a bad address is not found without asking the server', () => {
    const requests = stubServer(routes)
    open('/deals/abc')
    expect(screen.getByRole('heading', { name: 'Deal not found' })).toBeVisible()
    expect(requests).toEqual([])
  })

  it('QUA-6 says a deal that is gone is not found', async () => {
    stubServer({})
    open()
    expect(await screen.findByRole('heading', { name: 'Deal not found' })).toBeVisible()
  })

  it('QUA-6 shows a server error with a way to try again', async () => {
    const changing: Parameters<typeof stubServer>[0] = {
      ...routes,
      'GET /api/deals/5': { status: 500, body: { detail: 'The database is busy.' } },
    }
    stubServer(changing)
    const user = open()
    expect(await screen.findByText('The database is busy.')).toBeVisible()
    changing['GET /api/deals/5'] = routes['GET /api/deals/5']
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('heading', { name: 'Fleet tracking' })).toBeVisible()
  })
})
