import { QueryClientProvider } from '@tanstack/react-query'
import { render } from '@testing-library/react'
import { Tooltip } from 'radix-ui'
import type { ReactElement } from 'react'
import { MemoryRouter } from 'react-router'
import { MetaProvider, type Meta } from '../api/meta'
import { createQueryClient } from '../api/queryClient'
import { Toaster } from '../components/Toaster'

export const TEST_META: Meta = {
  today: '2026-06-15',
  now: '2026-06-15T09:30:00Z',
  time_zone: 'Europe/Berlin',
  stages: [
    { key: 'new', name: 'New', usual_probability: 5, open: true },
    { key: 'qualified', name: 'Qualified', usual_probability: 20, open: true },
    { key: 'proposal', name: 'Proposal', usual_probability: 40, open: true },
    { key: 'negotiation', name: 'Negotiation', usual_probability: 70, open: true },
    { key: 'won', name: 'Won', usual_probability: 100, open: false },
    { key: 'lost', name: 'Lost', usual_probability: 0, open: false },
  ],
}

type Options = { route?: string; meta?: Meta }

/** Renders with the router, query client, tooltips, toasts and meta that the app has. */
export function renderWithProviders(ui: ReactElement, { route = '/', meta = TEST_META }: Options = {}) {
  const client = createQueryClient()
  const result = render(
    <QueryClientProvider client={client}>
      <Tooltip.Provider>
        <MemoryRouter initialEntries={[route]}>
          <MetaProvider meta={meta}>{ui}</MetaProvider>
        </MemoryRouter>
        <Toaster />
      </Tooltip.Provider>
    </QueryClientProvider>,
  )
  return { ...result, client }
}
