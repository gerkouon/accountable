import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '../../test/render'
import type { FollowUp } from './api'
import { FollowUps } from './FollowUps'

const item = (id: number, description: string): FollowUp => ({
  id,
  description,
  kind: 'call',
  follow_up_date: '2026-06-16',
  contact_id: 7,
  deal_id: null,
  subject: 'Sam Lee',
  organization: 'Acme Ltd',
  created_at: '2026-06-05T09:00:00Z',
  added_by: 'Sam Lee',
})

/** Holds every save until the test answers it, so two can be on their way at once. */
function stubSaves() {
  const waiting: ((status: number) => void)[] = []
  vi.stubGlobal(
    'fetch',
    vi.fn(() => new Promise<Response>((resolve) => waiting.push((status) => resolve(new Response('{}', { status }))))),
  )
  return waiting
}

afterEach(() => vi.unstubAllGlobals())

describe('FollowUps', () => {
  it('DET-8 unticks a follow-up that was not saved, even when another was ticked straight after', async () => {
    const waiting = stubSaves()
    const user = userEvent.setup()
    renderWithProviders(<FollowUps items={[item(1, 'Send the quote'), item(2, 'Call back')]} today="2026-06-15" />)
    await user.click(screen.getByRole('checkbox', { name: /Send the quote/ }))
    await user.click(screen.getByRole('checkbox', { name: /Call back/ }))
    await waitFor(() => expect(waiting).toHaveLength(2))

    waiting[0](500)
    waiting[1](200)

    await waitFor(() => expect(screen.getByRole('checkbox', { name: /Send the quote/ })).not.toBeChecked())
    expect(screen.getByRole('checkbox', { name: /Call back/ })).toBeChecked()
    expect(await screen.findByText('The request failed (500).')).toBeInTheDocument()
  })
})
