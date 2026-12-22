import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '../../test/render'
import type { TimelineEntry } from './api'
import { TimelinePanel } from './TimelinePanel'

const entry = (id: number, description: string, day: number): TimelineEntry => ({
  id,
  description,
  kind: 'call',
  occurred_at: `2026-06-${String(day).padStart(2, '0')}T12:05:00Z`,
  follow_up_date: '2026-06-20',
  follow_up_done: false,
  contact_id: 7,
  deal_id: null,
  deal_name: null,
  from_stage: null,
  to_stage: null,
  editable: true,
  created_at: '2026-06-10T12:05:00Z',
  added_by: 'Sam Lee',
})

/** A timeline of two follow-ups. Each save is held until the test answers it, and the list shows what was saved. */
function stubApi() {
  const entries = [entry(1, 'Send the quote', 10), entry(2, 'Call back', 9)]
  const waiting: ((status: number) => void)[] = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      if (init?.method !== 'PATCH') return new Response(JSON.stringify(entries), { status: 200 })
      const saved = entries.find((each) => url.endsWith(`/${each.id}`))!
      return new Promise<Response>((resolve) =>
        waiting.push((status) => {
          if (status === 200) saved.follow_up_done = true
          resolve(new Response('{}', { status }))
        }),
      )
    }),
  )
  return waiting
}

afterEach(() => vi.unstubAllGlobals())

describe('TimelinePanel', () => {
  it('DET-8 keeps each tick while it saves, and unticks only the one that was not saved', async () => {
    const waiting = stubApi()
    const user = userEvent.setup()
    renderWithProviders(<TimelinePanel about={{ type: 'contact', id: 7 }} />)
    const first = await screen.findByRole('checkbox', { name: /10 Jun/ })
    const second = screen.getByRole('checkbox', { name: /9 Jun/ })

    await user.click(first)
    await user.click(second)
    await waitFor(() => expect(waiting).toHaveLength(2))
    expect(first).toBeChecked()
    expect(second).toBeChecked()

    waiting[0](500)
    waiting[1](200)

    await waitFor(() => expect(first).not.toBeChecked())
    expect(second).toBeChecked()
    expect(await screen.findByText('The request failed (500).')).toBeInTheDocument()
  })
})
