import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes, useLocation } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '../../test/render'
import { json, stubApi } from '../../test/stubApi'
import type { SearchResults } from './api'
import { SearchBox } from './SearchBox'

const nothing = { total: 0, items: [] }

const harbour: SearchResults = {
  organizations: { total: 1, items: [{ id: 1, name: 'Harbour Logistics' }] },
  contacts: { total: 1, items: [{ id: 7, name: 'Harriet Barr', organization_name: 'Harbour Logistics' }] },
  deals: {
    total: 8,
    items: [1, 2, 3, 4, 5].map((id) => ({ id, name: `Harbour deal ${id}`, organization_name: 'Harbour Logistics' })),
  },
}
const empty: SearchResults = { organizations: nothing, contacts: nothing, deals: nothing }

function Address() {
  return <p data-testid="address">{useLocation().pathname}</p>
}

/** The box on a page, with a server that answers every search with `reply`. */
function open(reply: (query: string) => Response | Promise<Response> = () => json(harbour)) {
  const calls = stubApi(({ path }) => reply(decodeURIComponent(path.replace('/search?q=', ''))))
  renderWithProviders(
    <Routes>
      <Route
        path="*"
        element={
          <>
            <SearchBox />
            <Address />
            <button type="button">Elsewhere</button>
          </>
        }
      />
    </Routes>,
  )
  return { calls, user: userEvent.setup() }
}

const box = () => screen.getByRole('combobox', { name: 'Search organizations, contacts and deals' })
const said = () => screen.getByRole('status')
const options = () => screen.queryAllByRole('option').map((option) => option.textContent)
const address = () => screen.getByTestId('address')

afterEach(() => vi.unstubAllGlobals())

describe('search box', () => {
  it('SRCH-1 asks nothing until something is typed, then asks once after a pause', async () => {
    const { calls, user } = open()
    await user.click(box())
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
    await user.type(box(), '  harb log ')
    await screen.findByRole('listbox')
    expect(calls.map((call) => call.path)).toEqual(['/search?q=harb%20log'])
  })

  it('SRCH-3 groups the results, with each record’s organization and how many more there are', async () => {
    const { user } = open()
    await user.type(box(), 'har')
    await screen.findByRole('listbox', { name: 'Search results' })
    expect(screen.getAllByRole('group').map((group) => group.getAttribute('aria-labelledby'))).toHaveLength(3)
    expect(screen.getByRole('group', { name: 'Organizations' })).toBeVisible()
    expect(screen.getByRole('group', { name: 'Contacts' })).toBeVisible()
    expect(screen.getByRole('group', { name: 'Deals' })).toHaveTextContent('3 more. Type more to narrow it down.')
    expect(screen.getByRole('option', { name: /^Harriet Barr/ })).toHaveTextContent('Harbour Logistics')
    expect(options()).toHaveLength(7)
    // Screen readers hear how many were found.
    expect(said()).toHaveTextContent('10 results.')
    expect(box()).toHaveAttribute('aria-expanded', 'true')
  })

  it('SRCH-3 leaves out a group with nothing in it', async () => {
    const { user } = open(() => json({ ...empty, contacts: harbour.contacts }))
    await user.type(box(), 'har')
    await screen.findByRole('listbox')
    expect(screen.getByRole('group', { name: 'Contacts' })).toBeVisible()
    expect(screen.queryByRole('group', { name: 'Organizations' })).not.toBeInTheDocument()
    expect(screen.queryByRole('group', { name: 'Deals' })).not.toBeInTheDocument()
    expect(said()).toHaveTextContent('1 result.')
  })

  it('SRCH-4 the arrow keys choose a result, round both ends, and Enter opens it and empties the box', async () => {
    const { user } = open()
    await user.type(box(), 'har')
    await screen.findByRole('listbox')
    const chosen = () => screen.queryByRole('option', { selected: true })
    expect(chosen()).not.toBeInTheDocument()

    await user.keyboard('{ArrowUp}')
    expect(chosen()).toHaveTextContent('Harbour deal 5')
    await user.keyboard('{ArrowDown}')
    expect(chosen()).toHaveTextContent('Harbour Logistics')
    await user.keyboard('{ArrowDown}')
    expect(chosen()).toHaveTextContent('Harriet Barr')
    expect(box()).toHaveAttribute('aria-activedescendant', chosen()!.id)
    expect(box()).toHaveFocus()

    await user.keyboard('{Enter}')
    expect(address()).toHaveTextContent('/contacts/7')
    expect(box()).toHaveValue('')
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
  })

  it('SRCH-4 Enter with no result chosen stays put', async () => {
    const { user } = open()
    await user.type(box(), 'har')
    await screen.findByRole('listbox')
    await user.keyboard('{Enter}')
    expect(address()).toHaveTextContent('/')
    expect(box()).toHaveValue('har')
  })

  it.each([
    [/^Harbour Logistics/, '/organizations/1'],
    [/^Harriet Barr/, '/contacts/7'],
    [/^Harbour deal 2/, '/deals/2'],
  ])('SRCH-4 clicking %s opens its page and empties the box', async (name, page) => {
    const { user } = open()
    await user.type(box(), 'har')
    await user.click(await screen.findByRole('option', { name }))
    expect(address()).toHaveTextContent(page)
    expect(box()).toHaveValue('')
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
  })

  it('SRCH-4 Escape closes the list and keeps what was typed, and leaving the box closes it too', async () => {
    const { user } = open()
    await user.type(box(), 'har')
    await screen.findByRole('listbox')
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
    expect(box()).toHaveValue('har')
    expect(box()).toHaveAttribute('aria-expanded', 'false')

    await user.keyboard('{ArrowDown}')
    expect(await screen.findByRole('listbox')).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Elsewhere' }))
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
  })

  it('SRCH-5 says it is searching, and says when nothing matches', async () => {
    let answer: (response: Response) => void = () => {}
    const { user } = open(() => new Promise<Response>((resolve) => (answer = resolve)))
    await user.type(box(), 'harbor')
    expect(said()).toHaveTextContent('Searching')
    await waitFor(() => expect(vi.mocked(fetch)).toHaveBeenCalled())
    answer(json(empty))
    await waitFor(() => expect(said()).toHaveTextContent('Nothing matches "harbor".'))
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
  })

  it('SRCH-5 says when the search fails', async () => {
    const { user } = open(() => json({ detail: 'The database is busy.' }, 500))
    await user.type(box(), 'har')
    await waitFor(() => expect(said()).toHaveTextContent("Search isn't working. Try again."))
  })

  it('SRCH-3 never shows the answer for what was typed before', async () => {
    const waiting = new Map<string, (response: Response) => void>()
    const { user } = open((query) => new Promise<Response>((resolve) => waiting.set(query, resolve)))
    await user.type(box(), 'har')
    await waitFor(() => expect(waiting.has('har')).toBe(true))
    await user.type(box(), 'z')
    // The answer for "har" arrives late, when the box already says "harz".
    waiting.get('har')!(json(harbour))
    await waitFor(() => expect(waiting.has('harz')).toBe(true))
    expect(options()).toEqual([])
    expect(said()).toHaveTextContent('Searching')
    waiting.get('harz')!(json(empty))
    await waitFor(() => expect(said()).toHaveTextContent('Nothing matches "harz".'))
  })
})
