import { act, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { TEST_META, renderWithProviders } from '../test/render'
import { json, stubApi } from '../test/stubApi'
import { AppShell } from './AppShell'

function Shell({ home = <h1>Dashboard</h1> }) {
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route index element={home} />
        <Route path="organizations" element={<h1>Organizations</h1>} />
      </Route>
    </Routes>
  )
}

describe('AppShell', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify(TEST_META), { status: 200 })),
    )
  })
  afterEach(() => vi.unstubAllGlobals())

  it('QUA-6 shows a loading message, then the page', async () => {
    renderWithProviders(<Shell />)
    expect(screen.getByRole('status', { name: 'Loading' })).toBeInTheDocument()
    expect(await screen.findByRole('heading', { name: 'Dashboard' })).toBeInTheDocument()
  })

  it('2.6 and QUA-2 has five sections in the rail, and the link that says Orgs is named with both Orgs and Organizations', async () => {
    renderWithProviders(<Shell />)
    await screen.findByRole('heading', { name: 'Dashboard' })
    const names = screen.getAllByRole('link').map((link) => link.getAttribute('aria-label'))
    // The visible word is in the name (WCAG 2.5.3, so voice control can say it), and so is the full word (spec 2.6).
    expect(names).toEqual(['Dashboard', 'Orgs, Organizations', 'Contacts', 'Deals', 'Pipeline'])
    expect(screen.getByText('Orgs')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Organizations/ })).toHaveAttribute('href', '/organizations')
    expect(screen.getByRole('link', { name: 'Dashboard' })).toHaveAttribute('aria-current', 'page')
  })

  it('2.6 the top bar holds the search box and the account button, also when the server is unreachable', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Promise.reject(new TypeError('Failed to fetch'))),
    )
    renderWithProviders(
      <Routes>
        <Route element={<AppShell search={<input aria-label="Search" />} account={<button>Me</button>} />}>
          <Route index element={<h1>Dashboard</h1>} />
        </Route>
      </Routes>,
    )
    await screen.findByRole('alert')
    expect(within(screen.getByRole('banner')).getByRole('textbox', { name: 'Search' })).toBeInTheDocument()
    expect(within(screen.getByRole('banner')).getByRole('button', { name: 'Me' })).toBeInTheDocument()
  })

  it('QUA-6 keeps the page, and what is typed in it, when a later request for the server’s time fails', async () => {
    const user = userEvent.setup()
    const { client } = renderWithProviders(<Shell home={<input aria-label="Note" />} />)
    await user.type(await screen.findByRole('textbox', { name: 'Note' }), 'half typed')

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Promise.reject(new TypeError('Failed to fetch'))),
    )
    await act(async () => {
      await client.refetchQueries({ queryKey: ['meta'] })
      await new Promise((resolve) => setTimeout(resolve, 20)) // the page hears of the failure a moment later
    })
    expect(client.getQueryState(['meta'])?.status).toBe('error')

    expect(screen.getByRole('textbox', { name: 'Note' })).toHaveValue('half typed')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('QUA-6 says so, in plain words, when the server is unreachable', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Promise.reject(new TypeError('Failed to fetch'))),
    )
    renderWithProviders(<Shell />)
    expect(
      await screen.findByText("Can't reach the Accountable server. Check that it is running, then reload."),
    ).toBeInTheDocument()
  })
})

describe('AppShell retry', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('QUA-6 Try again loads the page once the server answers', async () => {
    let working = false
    stubApi(() => (working ? json(TEST_META) : json({ detail: 'The database is busy.' }, 500)))
    const user = userEvent.setup()
    renderWithProviders(<Shell />)
    expect(await screen.findByRole('alert')).toHaveTextContent('The database is busy.')
    working = true
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('heading', { name: 'Dashboard' })).toBeInTheDocument()
  })
})
