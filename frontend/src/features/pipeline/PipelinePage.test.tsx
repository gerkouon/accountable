import type { DraggableLocation, DragDropContextProps } from '@hello-pangea/dnd'
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ComponentProps } from 'react'
import { Route, Routes } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { toast } from '../../lib/toast'
import { renderWithProviders } from '../../test/render'
import { makeDeal, stubServer } from '../deals/testing'
import { PipelinePage } from './PipelinePage'

// jsdom has no layout, so nothing can be dragged in it (the end-to-end tests do that). The real library still
// draws the board. This only keeps hold of the callbacks it was given, so a test can report a drag to them.
const board = vi.hoisted(() => ({ drag: undefined as unknown }))
vi.mock('@hello-pangea/dnd', async (importOriginal) => {
  const library = await importOriginal<typeof import('@hello-pangea/dnd')>()
  return {
    ...library,
    DragDropContext: (props: ComponentProps<typeof library.DragDropContext>) => {
      board.drag = props
      return <library.DragDropContext {...props} />
    },
  }
})
const drag = () => board.drag as DragDropContextProps
const announcer = { announce: () => {} }

const fleet = makeDeal({ id: 1, name: 'Fleet tracking', stage: 'new', value: 1000, probability: 5 })
const office = makeDeal({
  id: 2,
  name: 'Office fit-out',
  stage: 'new',
  position: 1,
  value: 3000,
  probability: 5,
  close_date: '2026-06-01',
})
const audit = makeDeal({ id: 3, name: 'Audit', stage: 'won', value: 500, probability: 100, close_date: null })

const lists = {
  'GET /api/deals': { body: [fleet, office, audit] },
  'GET /api/organizations': { body: [] },
  'GET /api/contacts': { body: [] },
}

const moved = (extra = {}) => ({
  body: {
    deal: { ...fleet, stage: 'won', close_date: '2026-06-15' },
    stage_changed: true,
    close_date_set: true,
    became_customer: true,
    contact_name: 'Ana Silva',
    ...extra,
  },
})

const column = (name: string) => within(screen.getByRole('region', { name }))
const figure = (name: string) => screen.getByRole('group', { name })
const card = (name: RegExp) => screen.getByRole('button', { name })
const at = (stage: string, index: number): DraggableLocation => ({ droppableId: stage, index })
const carrying = (id: number, source: DraggableLocation) => ({
  draggableId: String(id),
  type: 'DEFAULT',
  source,
  mode: 'FLUID' as const,
})

/** What the library reports when a card is let go. `to` is null when the drag was cancelled. */
async function drop(id: number, from: DraggableLocation, to: DraggableLocation | null) {
  await act(async () => {
    drag().onDragEnd({ ...carrying(id, from), destination: to, reason: 'DROP', combine: null }, announcer)
  })
}

async function open() {
  const user = userEvent.setup()
  renderWithProviders(
    <Routes>
      <Route path="/pipeline" element={<PipelinePage />} />
      <Route path="/deals/:id" element={<p>The deal page</p>} />
    </Routes>,
    { route: '/pipeline' },
  )
  await screen.findByText('Fleet tracking')
  return user
}

afterEach(() => {
  toast.clear()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('PipelinePage', () => {
  it('PIP-5 shows each column with its figures, and the open figures at the top', async () => {
    stubServer(lists)
    await open()
    for (const name of ['New', 'Qualified', 'Proposal', 'Negotiation', 'Won', 'Lost'])
      expect(screen.getByRole('region', { name })).toBeVisible()
    expect(column('New').getByLabelText('2 deals')).toBeVisible()
    expect(column('New').getByText('Expected USD 200')).toBeVisible()
    expect(column('Won').getByText('Won to date')).toBeVisible()
    expect(column('Lost').getByText('Lost to date')).toBeVisible()
    expect(figure('Open value')).toHaveTextContent('USD 4,000')
    expect(figure('Expected revenue')).toHaveTextContent('USD 200')
    expect(screen.getByText('2 open deals, USD 4,000 in play')).toBeVisible()
  })

  it('PIP-2 shows a card’s facts, with a Late chip when it applies and No close date when there is none', async () => {
    stubServer(lists)
    await open()
    const late = within(card(/Office fit-out/))
    expect(late.getByText('Acme Ltd · Ana Silva')).toBeVisible()
    expect(late.getByText('1 Jun 2026')).toBeVisible()
    expect(late.getByText('Late')).toBeVisible()
    expect(within(card(/Audit/)).getByText('No close date')).toBeVisible()
  })

  it('PIP-2 opens the deal on Enter, and not on other keys', async () => {
    stubServer(lists)
    const user = await open()
    card(/Fleet tracking/).focus()
    await user.keyboard('a')
    expect(screen.queryByText('The deal page')).not.toBeInTheDocument()
    await user.keyboard('{Enter}')
    expect(screen.getByText('The deal page')).toBeVisible()
  })

  it('PIP-2 opens the deal when its card is clicked', async () => {
    stubServer(lists)
    const user = await open()
    await user.click(screen.getByText('Fleet tracking'))
    expect(screen.getByText('The deal page')).toBeVisible()
  })

  it('PIP-6 adds a deal at New from the top, and at a column’s stage from its plus button', async () => {
    stubServer(lists)
    const user = await open()
    await user.click(screen.getByRole('button', { name: 'Add deal' }))
    expect(screen.getByLabelText(/^Stage/)).toHaveValue('new')
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

    await user.click(screen.getByRole('button', { name: 'Add deal in Proposal' }))
    expect(screen.getByLabelText(/^Stage/)).toHaveValue('proposal')
  })

  it('PIP-3 moves the card and the figures on the drop, then says what the server did', async () => {
    let answer = () => {}
    const routes: Parameters<typeof stubServer>[0] = {
      ...lists,
      'POST /api/deals/1/move': () => new Promise((resolve) => (answer = () => resolve(moved()))),
    }
    const requests = stubServer(routes)
    await open()
    await drop(1, at('new', 0), at('won', 0))

    // The server has not answered yet.
    await waitFor(() => expect(column('Won').getByText('Fleet tracking')).toBeVisible())
    expect(figure('Open value')).toHaveTextContent('USD 3,000')

    routes['GET /api/deals'] = {
      body: [{ ...fleet, stage: 'won', probability: 100, close_date: '2026-06-15' }, office, audit],
    }
    await act(async () => answer())
    expect(
      await screen.findByText('Moved to Won. Close date set to 15 Jun 2026. Ana Silva is now a customer.'),
    ).toBeInTheDocument()
    expect(requests).toContainEqual({ method: 'POST', url: '/api/deals/1/move', body: { stage: 'won', index: 0 } })
  })

  it('PIP-8 says nothing after a move that set no date and made no customer', async () => {
    const requests = stubServer({
      ...lists,
      'POST /api/deals/1/move': moved({ close_date_set: false, became_customer: false }),
    })
    await open()
    await drop(1, at('new', 0), at('new', 1))
    await waitFor(() => expect(requests.filter((sent) => sent.url === '/api/deals')).toHaveLength(2))
    expect(screen.queryByText(/^Moved to/)).not.toBeInTheDocument()
  })

  it('PIP-7 puts the card back and says so when the move fails', async () => {
    stubServer({ ...lists, 'POST /api/deals/1/move': { status: 500 } })
    await open()
    await drop(1, at('new', 0), at('qualified', 0))
    expect(await screen.findByText('The move did not go through. The card is back where it was.')).toBeInTheDocument()
    expect(column('New').getByText('Fleet tracking')).toBeVisible()
  })

  it('PIP-3 sends a quick second drop only after the first is answered, even when the first failed', async () => {
    let fail = () => {}
    const requests = stubServer({
      ...lists,
      'POST /api/deals/1/move': () => new Promise((resolve) => (fail = () => resolve({ status: 500 }))),
      'POST /api/deals/2/move': moved({ close_date_set: false, became_customer: false }),
    })
    const posts = () => requests.filter((sent) => sent.method === 'POST').map((sent) => sent.url)
    await open()
    await drop(1, at('new', 0), at('qualified', 0))
    await drop(2, at('new', 0), at('proposal', 0))
    expect(posts()).toEqual(['/api/deals/1/move'])
    await act(async () => fail())
    await waitFor(() => expect(posts()).toEqual(['/api/deals/1/move', '/api/deals/2/move']))
  })

  it('PIP-3 sends nothing when the drag is cancelled or the card goes back where it was', async () => {
    const requests = stubServer(lists)
    await open()
    await drop(1, at('new', 0), null)
    await drop(1, at('new', 0), at('new', 0))
    expect(requests.filter((sent) => sent.method === 'POST')).toEqual([])
  })

  it('PIP-3 draws a gap where the carried card will land, only in the column under it', async () => {
    stubServer(lists)
    await open()
    const gapsIn = () =>
      [...document.querySelectorAll('[data-landing-gap]')].map((gap) =>
        gap.closest('section')?.getAttribute('aria-label'),
      )
    const update = (destination: DraggableLocation | null) =>
      act(async () => drag().onDragUpdate!({ ...carrying(1, at('new', 0)), destination, combine: null }, announcer))

    expect(gapsIn()).toEqual([])
    await act(async () => drag().onDragStart!(carrying(1, at('new', 0)), announcer))
    expect(gapsIn()).toEqual(['New'])
    await update(at('qualified', 0))
    expect(gapsIn()).toEqual(['Qualified'])
    await update(at('new', 2))
    expect(gapsIn()).toEqual(['New'])
    await update(null)
    expect(gapsIn()).toEqual([])
  })

  it('PIP-4 picks a card up with Space, and Escape puts it back with nothing sent', async () => {
    const requests = stubServer(lists)
    await open()
    const gaps = () => document.querySelectorAll('[data-landing-gap]')
    // The drag library reads the old key codes, which user-event does not send.
    const space = 32
    const escape = 27

    fireEvent.keyDown(card(/Fleet tracking/), { keyCode: space })
    await waitFor(() => expect(gaps()).toHaveLength(1))
    fireEvent.keyDown(window, { keyCode: escape })
    await waitFor(() => expect(gaps()).toHaveLength(0))
    expect(requests.filter((sent) => sent.method === 'POST')).toEqual([])
    expect(column('New').getByText('Fleet tracking')).toBeVisible()
  })

  it('PIP-3 flashes the dropped card for a moment', async () => {
    stubServer({ ...lists, 'POST /api/deals/1/move': moved({ close_date_set: false, became_customer: false }) })
    await open()
    const flash = 'animate-[landed_1.2s_ease-out]'
    // The test's own clock, so nothing waits out the flash.
    vi.useFakeTimers()
    await drop(1, at('new', 0), at('new', 1))
    expect(card(/Fleet tracking/)).toHaveClass(flash)
    act(() => vi.advanceTimersByTime(1200))
    expect(card(/Fleet tracking/)).toHaveClass(flash)
    act(() => vi.advanceTimersByTime(100))
    expect(card(/Fleet tracking/)).not.toHaveClass(flash)
  })

  it('QUA-6 shows that the board is loading, then a server error with a way to try again', async () => {
    const routes: Parameters<typeof stubServer>[0] = {
      ...lists,
      'GET /api/deals': { status: 500, body: { detail: 'The database is busy.' } },
    }
    stubServer(routes)
    const user = userEvent.setup()
    renderWithProviders(<PipelinePage />)
    expect(screen.getByRole('status', { name: 'Loading the pipeline' })).toBeInTheDocument()
    expect(await screen.findByText('The database is busy.')).toBeVisible()
    routes['GET /api/deals'] = lists['GET /api/deals']
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('Fleet tracking')).toBeVisible()
  })
})
