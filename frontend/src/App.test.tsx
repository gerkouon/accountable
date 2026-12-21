import { screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { App } from './App'
import { TEST_META, renderWithProviders } from './test/render'
import { json, stubApi } from './test/stubApi'

beforeEach(() => {
  stubApi(({ path }) => {
    if (path === '/meta') return json(TEST_META)
    if (path.startsWith('/dashboard')) return new Promise<Response>(() => {})
    return json([])
  })
})
afterEach(() => vi.unstubAllGlobals())

describe('App', () => {
  it.each([
    ['/', 'Dashboard'],
    ['/organizations', 'Organizations'],
    ['/contacts', 'Contacts'],
    ['/deals', 'Deals'],
    ['/pipeline', 'Pipeline'],
  ])('RUN-1 the address %s opens %s', async (route, title) => {
    renderWithProviders(<App />, { route })
    expect(await screen.findByRole('heading', { level: 1, name: title })).toBeInTheDocument()
  })

  it.each([
    ['/organizations/none', 'Organization not found'],
    ['/contacts/none', 'Contact not found'],
    ['/deals/none', 'Deal not found'],
    ['/invoices', 'Page not found'],
  ])('QUA-6 the address %s says "%s", with a way back to the dashboard', async (route, title) => {
    renderWithProviders(<App />, { route })
    expect(await screen.findByRole('heading', { name: title })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Go to the dashboard' })).toHaveAttribute('href', '/')
    expect(document.title).toBe(`${title} · Accountable`)
  })
})
