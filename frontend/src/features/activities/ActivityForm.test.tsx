import { useQueryClient } from '@tanstack/react-query'
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState, type ReactNode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { metaQueryKey } from '../../api/meta'
import { TEST_META, renderWithProviders } from '../../test/render'
import { ActivityForm } from './ActivityForm'
import type { TimelineEntry } from './api'

type Sent = { method: string; url: string; body: Record<string, unknown> }

function stubApi(reply?: (sent: Sent) => Response | undefined) {
  const sent: Sent[] = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const call = { method: init?.method ?? 'GET', url, body: init?.body ? JSON.parse(String(init.body)) : {} }
      if (call.method === 'GET') return new Response('{}', { status: 200 })
      sent.push(call)
      return reply?.(call) ?? new Response('{}', { status: 201 })
    }),
  )
  return sent
}

afterEach(() => vi.unstubAllGlobals())

const field = (name: string) => screen.getByLabelText(new RegExp(`^${name}`))
// The server's "now" in the test data is 09:30 UTC on 15 Jun 2026. The form shows it in the viewer's own time zone.
const localNow = () => {
  const date = new Date(TEST_META.now)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

/** As if the server's time had been read ten minutes ago, as on a page that sat open. */
function ReadTenMinutesAgo({ children }: { children: ReactNode }) {
  const client = useQueryClient()
  useState(() => client.setQueryData(metaQueryKey, TEST_META, { updatedAt: Date.now() - 10 * 60_000 }))
  return children
}

describe('ActivityForm', () => {
  it('DET-7 accepts a time that has passed since the server’s time was read, and still refuses a later one', async () => {
    const sent = stubApi((call) => (call.method === 'PATCH' ? new Response('{}', { status: 200 }) : undefined))
    const user = userEvent.setup()
    const entry: TimelineEntry = {
      id: 3,
      kind: 'call',
      description: 'First call',
      occurred_at: new Date(2026, 5, 10, 14, 5).toISOString(),
      follow_up_date: null,
      follow_up_done: false,
      contact_id: 7,
      deal_id: null,
      deal_name: null,
      from_stage: null,
      to_stage: null,
      editable: true,
    }
    renderWithProviders(
      <ReadTenMinutesAgo>
        <ActivityForm open onOpenChange={() => {}} entry={entry} />
      </ReadTenMinutesAgo>,
    )
    const minutesAfterReading = (minutes: number) => {
      const date = new Date(new Date(TEST_META.now).getTime() + minutes * 60_000)
      const pad = (n: number) => String(n).padStart(2, '0')
      return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
    }

    await user.clear(field('When'))
    await user.type(field('When'), minutesAfterReading(15))
    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(await screen.findByText("Choose a time that isn't in the future.")).toBeVisible()
    expect(sent).toHaveLength(0)

    await user.clear(field('When'))
    await user.type(field('When'), minutesAfterReading(5))
    await user.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(sent).toHaveLength(1))
  })

  it('DET-5 asks for type, description, when and an optional follow-up date', () => {
    stubApi()
    renderWithProviders(<ActivityForm open onOpenChange={() => {}} about={{ type: 'contact', id: 7 }} />)
    expect(screen.getByRole('dialog', { name: 'Log activity' })).toBeVisible()
    expect(field('Type')).toHaveValue('note')
    expect(field('Description')).toHaveValue('')
    expect(field('Follow-up date')).toHaveValue('')
  })

  it('DET-5 starts the time as the server’s now, not the computer’s clock', () => {
    stubApi()
    renderWithProviders(<ActivityForm open onOpenChange={() => {}} about={{ type: 'deal', id: 5 }} />)
    expect(field('When')).toHaveValue(localNow())
  })

  it('DET-5 refuses a time in the future next to its field, and sends nothing', async () => {
    const sent = stubApi()
    const user = userEvent.setup()
    renderWithProviders(<ActivityForm open onOpenChange={() => {}} about={{ type: 'contact', id: 7 }} />)
    await user.type(field('Description'), 'Called')
    const tomorrow = new Date(TEST_META.now)
    tomorrow.setDate(tomorrow.getDate() + 1)
    await user.clear(field('When'))
    await user.type(
      field('When'),
      `${tomorrow.getFullYear()}-${String(tomorrow.getMonth() + 1).padStart(2, '0')}-${String(tomorrow.getDate()).padStart(2, '0')}T09:00`,
    )
    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(await screen.findByText("Choose a time that isn't in the future.")).toBeVisible()
    expect(field('When')).toHaveAttribute('aria-invalid', 'true')
    expect(sent).toHaveLength(0)
  })

  it('DET-5 asks for a description', async () => {
    const sent = stubApi()
    const user = userEvent.setup()
    renderWithProviders(<ActivityForm open onOpenChange={() => {}} about={{ type: 'contact', id: 7 }} />)
    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(await screen.findByText('Enter a description.')).toBeVisible()
    expect(sent).toHaveLength(0)
  })

  it('DET-5 logs on the contact or the deal it was opened from', async () => {
    const sent = stubApi()
    const user = userEvent.setup()
    renderWithProviders(<ActivityForm open onOpenChange={() => {}} about={{ type: 'deal', id: 5 }} />)
    await user.selectOptions(field('Type'), 'email')
    await user.type(field('Description'), 'Sent the quote')
    await user.type(field('Follow-up date'), '2026-06-22')
    await user.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(sent).toHaveLength(1))
    expect(sent[0]).toMatchObject({
      method: 'POST',
      url: '/api/deals/5/activities',
      body: { kind: 'email', description: 'Sent the quote', follow_up_date: '2026-06-22' },
    })
    expect(typeof sent[0].body.occurred_at).toBe('string')
  })

  it('DET-7 an edit starts from the entry and does not send a time it did not change', async () => {
    const sent = stubApi((call) => (call.method === 'PATCH' ? new Response('{}', { status: 200 }) : undefined))
    const user = userEvent.setup()
    const entry: TimelineEntry = {
      id: 3,
      kind: 'call',
      description: 'First call',
      occurred_at: new Date(2026, 5, 10, 14, 5, 42).toISOString(),
      follow_up_date: '2026-06-20',
      follow_up_done: false,
      contact_id: 7,
      deal_id: null,
      deal_name: null,
      from_stage: null,
      to_stage: null,
      editable: true,
    }
    renderWithProviders(<ActivityForm open onOpenChange={() => {}} entry={entry} />)
    expect(screen.getByRole('dialog', { name: 'Edit activity' })).toBeVisible()
    expect(field('Type')).toHaveValue('call')
    expect(field('Description')).toHaveValue('First call')
    expect(field('When')).toHaveValue('2026-06-10T14:05')
    expect(field('Follow-up date')).toHaveValue('2026-06-20')

    await user.clear(field('Description'))
    await user.type(field('Description'), 'Second call')
    await user.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(sent).toHaveLength(1))
    expect(sent[0].method).toBe('PATCH')
    expect(sent[0].url).toBe('/api/activities/3')
    expect(sent[0].body).toEqual({ kind: 'call', description: 'Second call', follow_up_date: '2026-06-20' })
  })

  it('DET-5 shows a refusal from the server next to its field', async () => {
    stubApi(
      () =>
        new Response(
          JSON.stringify({
            detail: [
              { type: 'value_error', loc: ['body', 'occurred_at'], msg: "Choose a time that isn't in the future." },
            ],
          }),
          {
            status: 422,
          },
        ),
    )
    const user = userEvent.setup()
    renderWithProviders(<ActivityForm open onOpenChange={() => {}} about={{ type: 'contact', id: 7 }} />)
    await user.type(field('Description'), 'Called')
    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(await screen.findByText("Choose a time that isn't in the future.")).toBeVisible()
    expect(field('When')).toHaveAttribute('aria-invalid', 'true')
  })
})
