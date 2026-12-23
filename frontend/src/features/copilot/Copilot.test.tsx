import { useQuery } from '@tanstack/react-query'
import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Link, Route, Routes } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AppShell } from '../../components/AppShell'
import { renderWithProviders, TEST_META } from '../../test/render'
import { json, stubApi, type Call } from '../../test/stubApi'
import { CopilotButton } from './CopilotButton'
import { CopilotPanel, EMPTY_PANEL, NO_KEY } from './CopilotPanel'
import { BROKE_OFF, CopilotProvider } from './CopilotProvider'
import type { CopilotEvent } from './events'

const saved = (conversation: string[]): CopilotEvent => ({ type: 'messages', messages: conversation })
const answer = (text: string): CopilotEvent => ({ type: 'answer', text })
const MOVE: CopilotEvent = {
  type: 'proposal',
  id: 'call_1',
  title: 'Move Fleet tracking to Negotiation',
  lines: ['Stage: Proposal to Negotiation', 'Probability: 40% to 70%'],
}

const lines = (events: CopilotEvent[]) => events.map((event) => `${JSON.stringify(event)}\n`).join('')
const streamed = (...events: CopilotEvent[]) => new Response(lines(events))

/** A reply that the test sends a piece at a time. */
function held() {
  let controller!: ReadableStreamDefaultController<Uint8Array>
  const body = new ReadableStream<Uint8Array>({ start: (given) => void (controller = given) })
  return {
    response: new Response(body),
    send: (...events: CopilotEvent[]) => act(async () => controller.enqueue(new TextEncoder().encode(lines(events)))),
    end: () => act(async () => controller.close()),
    drop: () => act(async () => controller.error(new TypeError('Connection lost'))),
  }
}

/** Stands in for a page that reads records, to see that it is read again. */
function Deals() {
  useQuery({ queryKey: ['deals'], queryFn: () => fetch('/api/deals').then((response) => response.json()) })
  return (
    <>
      <h1>Deals page</h1>
      <Link to="/other">Go elsewhere</Link>
    </>
  )
}

type Reply = Response | (() => Response | Promise<Response>)

function start(replies: Reply[] = [], { ready = true } = {}) {
  const calls = stubApi(({ method, path }) => {
    if (path === '/meta') return json(TEST_META)
    if (path === '/deals') return json([])
    if (path === '/copilot') return json({ ready })
    if (method === 'POST' && path === '/copilot/chat') {
      const reply = replies.shift()
      return typeof reply === 'function' ? reply() : reply
    }
    return undefined
  })
  const view = renderWithProviders(
    <CopilotProvider>
      <Routes>
        <Route element={<AppShell assistant={<CopilotButton />} aside={<CopilotPanel />} />}>
          <Route index element={<Deals />} />
          <Route path="other" element={<h1>Other page</h1>} />
        </Route>
      </Routes>
    </CopilotProvider>,
  )
  const user = userEvent.setup()
  const chats = () => calls.filter((call: Call) => call.path === '/copilot/chat').map((call) => call.body)
  const reads = () => calls.filter((call) => call.path === '/deals').length
  return { ...view, user, chats, reads }
}

const button = () => screen.getByRole('button', { name: 'Copilot' })
const box = () => screen.getByRole('textbox', { name: 'Ask or tell the Copilot' })
const panel = () => screen.queryByRole('complementary', { name: 'Copilot' })

async function openPanel(user: ReturnType<typeof userEvent.setup>) {
  await screen.findByRole('heading', { name: 'Deals page' })
  await user.click(button())
  await waitFor(() => expect(box()).not.toHaveAttribute('readonly'))
}

async function ask(user: ReturnType<typeof userEvent.setup>, message: string) {
  await user.type(box(), `${message}{Enter}`)
}

afterEach(() => vi.unstubAllGlobals())

describe('the Copilot panel', () => {
  it('CPL-1 opens and closes from the top bar, and stays open as you move between pages', async () => {
    const { user } = start()
    await screen.findByRole('heading', { name: 'Deals page' })
    expect(panel()).not.toBeInTheDocument()

    await openPanel(user)
    expect(button()).toHaveAttribute('aria-expanded', 'true')
    expect(within(panel()!).getByText(EMPTY_PANEL)).toBeInTheDocument()
    await user.click(screen.getByRole('link', { name: 'Go elsewhere' }))
    expect(screen.getByRole('heading', { name: 'Other page' })).toBeInTheDocument()
    expect(panel()).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Close Copilot' }))
    expect(panel()).not.toBeInTheDocument()
  })

  it('2.6 takes the focus to the message box, and Escape gives it back to the button', async () => {
    const { user } = start()
    await openPanel(user)
    expect(box()).toHaveFocus()

    await user.keyboard('{Escape}')

    expect(panel()).not.toBeInTheDocument()
    expect(button()).toHaveFocus()
  })

  it('CPL-2 keeps the conversation while closed, and sends it with a follow-up', async () => {
    const { user, chats } = start([
      streamed(answer('Two deals.'), saved(['one'])),
      streamed(answer('The first.'), saved(['one', 'two'])),
    ])
    await openPanel(user)
    await ask(user, 'Which deals?')
    await screen.findByText('Two deals.')
    await user.click(button())
    await user.click(button())
    expect(screen.getByText('Two deals.')).toBeInTheDocument()

    await ask(user, 'Which is bigger?')
    await screen.findByText('The first.')

    expect(chats()).toEqual([
      { messages: [], message: 'Which deals?' },
      { messages: ['one'], message: 'Which is bigger?' },
    ])
  })

  it('CPL-3 shows each tool as it is used, with the message box off until it has finished', async () => {
    const reply = held()
    const { user, chats } = start([reply.response])
    await openPanel(user)
    await user.type(box(), 'First line{Shift>}{Enter}{/Shift}second{Enter}')

    expect(box()).toHaveAttribute('readonly')
    expect(screen.getByRole('button', { name: 'Send' })).toBeDisabled()
    await reply.send({ type: 'tool', id: '1', label: 'Looking up deals', state: 'running' })
    expect(await screen.findByText('Looking up deals')).toBeInTheDocument()
    await reply.send({ type: 'tool', id: '1', label: 'Looked up deals', state: 'done' })
    expect(await screen.findByText('Looked up deals')).toBeInTheDocument()
    expect(screen.queryByText('Looking up deals')).not.toBeInTheDocument()

    await reply.send(answer('None.'), saved([]))
    await reply.end()

    expect(box()).not.toHaveAttribute('readonly')
    expect(chats()[0]?.message).toBe('First line\nsecond')
  })

  it('CPL-4 shows links, images and formatting as the text they are', async () => {
    const text = '**Bold** [a link](https://example.com) <img src="https://example.com/x.png">'
    const { user } = start([streamed(answer(text), saved([]))])
    await openPanel(user)
    await ask(user, 'Anything')

    expect(await screen.findByText(text)).toBeInTheDocument()
    expect(within(panel()!).queryByRole('link')).not.toBeInTheDocument()
    expect(within(panel()!).queryByRole('img')).not.toBeInTheDocument()
  })

  it('CPL-9 to CPL-12 confirms a change, shows it is done, and reads the page again', async () => {
    const { user, chats, reads } = start([
      streamed(MOVE, saved(['asked'])),
      streamed({ type: 'outcome', id: 'call_1', state: 'done' }, saved(['saved']), answer('Moved.'), saved(['end'])),
    ])
    await openPanel(user)
    await ask(user, 'Move it')

    const card = await screen.findByRole('group', { name: 'Move Fleet tracking to Negotiation' })
    expect(within(card).getByText('Probability: 40% to 70%')).toBeInTheDocument()
    expect(box()).not.toHaveAttribute('readonly')
    const before = reads()
    await user.click(within(card).getByRole('button', { name: 'Confirm' }))

    expect(await within(card).findByText('Done')).toBeInTheDocument()
    expect(await screen.findByText('Moved.')).toBeInTheDocument()
    expect(within(card).queryByRole('button')).not.toBeInTheDocument()
    await waitFor(() => expect(reads()).toBeGreaterThan(before))
    expect(chats()[1]).toEqual({ messages: ['asked'], decision: { id: 'call_1', confirm: true } })
    expect(box()).toHaveFocus()
  })

  it.each([
    [{ state: 'cancelled' as const }, 'Cancel', 'Cancelled'],
    [{ state: 'failed' as const, message: 'Deal not found' }, 'Confirm', 'Deal not found'],
  ])('CPL-11 and CPL-12 shows how a card ended: %o', async (outcome, press, words) => {
    const { user, reads } = start([
      streamed(MOVE, saved([])),
      streamed({ type: 'outcome', id: 'call_1', ...outcome }, saved([])),
    ])
    await openPanel(user)
    await ask(user, 'Move it')
    const before = reads()

    await user.click(await screen.findByRole('button', { name: press }))

    expect(await screen.findByText(words)).toBeInTheDocument()
    expect(reads()).toBe(before)
  })

  it('CPL-11 cancels the waiting card when a new message is sent', async () => {
    const { user } = start([streamed(MOVE, saved([])), streamed(answer('Fine.'), saved([]))])
    await openPanel(user)
    await ask(user, 'Move it')
    await screen.findByRole('button', { name: 'Confirm' })

    await ask(user, 'Never mind')

    expect(await screen.findByText('Cancelled')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Confirm' })).not.toBeInTheDocument()
  })

  it('CPL-14 says when there is no key, and takes no message', async () => {
    const { user } = start([], { ready: false })
    await screen.findByRole('heading', { name: 'Deals page' })
    await user.click(button())

    expect(await screen.findByText(NO_KEY)).toBeInTheDocument()
    expect(box()).toHaveAttribute('readonly')
    expect(screen.getByRole('button', { name: 'Send' })).toBeDisabled()
  })

  it.each(["Today's free requests are used up. Try again tomorrow.", 'OpenRouter refused the key.'])(
    'CPL-14 shows the problem the server sends: %s',
    async (message) => {
      const { user } = start([streamed({ type: 'error', message }, saved([]))])
      await openPanel(user)
      await ask(user, 'Hello')

      expect(await screen.findByText(message)).toBeInTheDocument()
      expect(box()).not.toHaveAttribute('readonly')
    },
  )

  it('CPL-14 says when the reply breaks off, and leaves no tool running', async () => {
    const reply = held()
    const { user } = start([reply.response])
    await openPanel(user)
    await ask(user, 'Hello')
    await reply.send({ type: 'tool', id: '1', label: 'Looking up deals', state: 'running' })

    await reply.drop()

    expect(await screen.findByText(BROKE_OFF)).toBeInTheDocument()
    expect(screen.getByText('Failed:')).toBeInTheDocument()
  })

  it('CPL-12 marks a card whose answer never came, and reads the page again', async () => {
    const { user, reads } = start([streamed(MOVE, saved([])), streamed()])
    await openPanel(user)
    await ask(user, 'Move it')
    const before = reads()

    await user.click(await screen.findByRole('button', { name: 'Confirm' }))

    expect(await screen.findByText(BROKE_OFF)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Confirm' })).not.toBeInTheDocument()
    await waitFor(() => expect(reads()).toBeGreaterThan(before))
  })

  it('CPL-12 lets a confirm that never got through be tried again', async () => {
    const { user } = start([streamed(MOVE, saved([])), () => Promise.reject(new TypeError('offline'))])
    await openPanel(user)
    await ask(user, 'Move it')

    await user.click(await screen.findByRole('button', { name: 'Confirm' }))

    expect(await screen.findByText(/Can't reach the Accountable server/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Confirm' })).toBeInTheDocument()
  })

  it("CPL-14 shows the server's own words when it refuses the call", async () => {
    const { user } = start([json({ detail: [{ msg: 'Too long' }] }, 422)])
    await openPanel(user)
    await ask(user, 'Hello')

    expect(await screen.findByText('The request failed (422).')).toBeInTheDocument()
  })
})
