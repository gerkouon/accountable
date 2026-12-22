import { vi } from 'vitest'
import type { Deal } from './api'

export function makeDeal(extra: Partial<Deal> = {}): Deal {
  return {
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
    ...extra,
  }
}

type Reply = { status?: number; body?: unknown }
type Sent = { method: string; url: string; body: unknown }
type Route = Reply | ((sent: Sent) => Reply | Promise<Reply>)

/**
 * A stand-in for the server. Each route is named like `GET /api/deals`, and anything else answers 404.
 * Returns what was asked of it, in order. A test may change `routes` while it runs.
 */
export function stubServer(routes: Record<string, Route>): Sent[] {
  const requests: Sent[] = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const sent = { method: init?.method ?? 'GET', url, body: init?.body ? JSON.parse(String(init.body)) : undefined }
      requests.push(sent)
      const route = routes[`${sent.method} ${url}`] ?? { status: 404, body: { detail: 'Not found' } }
      const { status = 200, body = null } = typeof route === 'function' ? await route(sent) : route
      return new Response(status === 204 ? null : JSON.stringify(body), { status })
    }),
  )
  return requests
}
