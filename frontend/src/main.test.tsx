import { act, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { TEST_META } from './test/render'
import { storeSession } from './test/session'
import { json, stubApi } from './test/stubApi'

afterEach(() => vi.unstubAllGlobals())

describe('main', () => {
  it('RUN-1 starting the app puts it on the page, at the dashboard', async () => {
    storeSession()
    stubApi(({ path }) => (path === '/meta' ? json(TEST_META) : new Promise<Response>(() => {})))
    const root = document.body.appendChild(document.createElement('div'))
    root.id = 'root'

    await act(() => import('./main'))

    expect(await screen.findByRole('heading', { level: 1, name: 'Dashboard' })).toBeInTheDocument()
    expect(screen.getByRole('navigation', { name: 'Sections' })).toBeInTheDocument()
  })
})
