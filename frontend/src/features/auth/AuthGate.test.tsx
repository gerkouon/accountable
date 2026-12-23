import { QueryClientProvider, useQuery } from '@tanstack/react-query'
import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createQueryClient } from '../../api/queryClient'
import { toast } from '../../lib/toast'
import { THEME_KEY } from '../../lib/theme'
import { TEST_PASSWORD, storeSession, supabaseSession } from '../../test/session'
import { json } from '../../test/stubApi'

type Sent = { url: string; token: string | undefined; body: Record<string, unknown> }

type Server = {
  /** What Supabase does when asked for a token. */
  supabase?: 'works' | 'is down' | 'refuses to renew'
  api?: (url: string) => Response | Promise<Response>
  logout?: () => Promise<Response>
}

/** Stands in for Supabase Auth and for the app's own server. */
function serve({
  supabase = 'works',
  api = () => json({ name: 'Acme Ltd' }),
  logout = async () => new Response(null, { status: 204 }),
}: Server = {}) {
  const sent: Sent[] = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const body = init?.body ? JSON.parse(String(init.body)) : {}
      const headers = (init?.headers ?? {}) as Record<string, string>
      sent.push({ url, token: headers.Authorization, body })
      if (!url.startsWith('http://supabase.test')) return api(url)
      if (supabase === 'is down') throw new TypeError('Failed to fetch')
      if (url.includes('/logout')) return logout()
      const renewing = url.includes('grant_type=refresh_token')
      if (renewing ? supabase === 'refuses to renew' : body.password !== TEST_PASSWORD) {
        return json({ error_code: 'invalid_credentials', msg: 'Invalid login credentials' }, 400)
      }
      return json({ ...supabaseSession(body.email), access_token: renewing ? 'renewed-token' : 'new-token' })
    }),
  )
  const apiCalls = () => sent.filter((call) => call.url.startsWith('/api'))
  return { sent, apiCalls }
}

/** The gate with one page behind it, loaded afresh, as when the browser opens an address. */
async function open(route = '/contacts/5') {
  vi.resetModules()
  const { AuthGate } = await import('./AuthGate')
  const { signOut } = await import('./session')
  const { api } = await import('../../api/client')
  const { CopilotProvider } = await import('../copilot/CopilotProvider')
  const { useCopilot } = await import('../copilot/useCopilot')
  const client = createQueryClient()

  function Said() {
    const { items, say } = useCopilot()
    return (
      <>
        <p>{items.map((item) => (item.kind === 'you' ? item.text : ''))}</p>
        <button type="button" onClick={() => say('About Acme')}>
          Ask the Copilot
        </button>
      </>
    )
  }

  function Page() {
    const { pathname } = useLocation()
    const { data } = useQuery({ queryKey: ['record'], queryFn: () => api.get<{ name: string }>('/record') })
    return (
      <>
        <h1>Page at {pathname}</h1>
        <p>{data?.name}</p>
        <button type="button" onClick={() => void signOut()}>
          Sign out
        </button>
      </>
    )
  }
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[route]}>
        <AuthGate>
          <CopilotProvider>
            <Page />
            <Said />
          </CopilotProvider>
        </AuthGate>
      </MemoryRouter>
    </QueryClientProvider>,
  )
  return { client, user: userEvent.setup(), api, signOut }
}

/** An answer the test gives when it chooses to, to stand for a slow one. */
function heldAnswer() {
  let give!: (response: Response) => void
  const promise = new Promise<Response>((resolve) => (give = resolve))
  return { promise, give }
}

const signInScreen = () => screen.findByRole('heading', { level: 1, name: 'Sign in' })

async function fillIn(user: ReturnType<typeof userEvent.setup>, password: string) {
  await user.type(screen.getByLabelText('Email'), 'sam.lee@example.com')
  await user.type(screen.getByLabelText('Password'), password)
  await user.click(screen.getByRole('button', { name: 'Sign in' }))
}

afterEach(() => vi.unstubAllGlobals())

describe('signing in', () => {
  it('AUTH-1 signed out, an address shows the sign-in screen and calls no /api route', async () => {
    const { sent } = serve()
    await open()
    expect(await signInScreen()).toBeVisible()
    expect(screen.getByText('Use the email and password your team set up for you.')).toBeVisible()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.queryByText(/Page at/)).not.toBeInTheDocument()
    expect(document.title).toBe('Sign in · Accountable')
    expect(sent).toHaveLength(0)
  })

  it('AUTH-2 offers an email and a password, and no other way in', async () => {
    serve()
    await open()
    await signInScreen()
    expect(screen.getByLabelText('Email')).toHaveAttribute('autocomplete', 'username')
    expect(screen.getByLabelText('Password')).toHaveAttribute('type', 'password')
    expect(screen.getAllByRole('button').map((button) => button.textContent)).toEqual(['Sign in'])
    expect(screen.queryByRole('link')).not.toBeInTheDocument()
  })

  it('AUTH-1 after signing in, the page that was asked for opens, and its calls carry the token', async () => {
    const { apiCalls } = serve()
    const { user } = await open()
    await signInScreen()
    await fillIn(user, TEST_PASSWORD)
    expect(await screen.findByRole('heading', { name: 'Page at /contacts/5' })).toBeVisible()
    expect(await screen.findByText('Acme Ltd')).toBeVisible()
    expect(apiCalls()).toEqual([{ url: '/api/record', token: 'Bearer new-token', body: {} }])
  })

  it('AUTH-2 asks for both fields and sends nothing without them', async () => {
    const { sent } = serve()
    const { user } = await open()
    await signInScreen()
    await user.click(screen.getByRole('button', { name: 'Sign in' }))
    expect(await screen.findByText('Enter your email address.')).toBeVisible()
    expect(screen.getByText('Enter your password.')).toBeVisible()
    expect(sent).toHaveLength(0)
  })

  it('AUTH-2 says so when the email or password is wrong', async () => {
    serve()
    const { user } = await open()
    await signInScreen()
    await fillIn(user, 'wrong')
    expect(await screen.findByRole('alert')).toHaveTextContent('The email or password is wrong.')
  })

  it('AUTH-2 says so when the sign-in service cannot be reached', async () => {
    serve({ supabase: 'is down' })
    const { user } = await open()
    await signInScreen()
    await fillIn(user, TEST_PASSWORD)
    expect(await screen.findByRole('alert')).toHaveTextContent(
      "Can't reach the sign-in service. Check your internet connection and try again.",
    )
  })
})

describe('staying signed in', () => {
  it('AUTH-5 a sign-in kept by the browser opens the page at once', async () => {
    storeSession()
    const { apiCalls } = serve()
    await open()
    expect(await screen.findByText('Acme Ltd')).toBeVisible()
    expect(apiCalls()[0].token).toBe('Bearer token-of-sam.lee@example.com')
  })

  it('AUTH-5 a sign-in about to run out renews itself', async () => {
    storeSession('sam.lee@example.com', 30)
    const { apiCalls } = serve()
    await open()
    expect(await screen.findByText('Acme Ltd')).toBeVisible()
    expect(apiCalls()[0].token).toBe('Bearer renewed-token')
  })

  it('AUTH-5 one that cannot be renewed gives the sign-in screen with a message', async () => {
    storeSession('sam.lee@example.com', -60)
    const { apiCalls } = serve({ supabase: 'refuses to renew' })
    await open()
    expect(await signInScreen()).toBeVisible()
    expect(screen.getByRole('alert')).toHaveTextContent('Your sign-in has ended. Sign in again.')
    expect(apiCalls()).toHaveLength(0)
  })

  it('AUTH-5 one the server refuses gives the sign-in screen with a message, and keeps nothing', async () => {
    storeSession()
    serve({ api: () => json({ detail: 'Sign in first.' }, 401) })
    const { client } = await open()
    expect(await screen.findByText('Your sign-in has ended. Sign in again.')).toBeVisible()
    await waitFor(() => expect(client.getQueryCache().getAll()).toHaveLength(0))
    expect(localStorage.getItem('accountable.session')).toBeNull()
  })
})

describe('signing out', () => {
  it('AUTH-6 shows the sign-in screen with no message, and keeps no data but the theme', async () => {
    storeSession()
    localStorage.setItem(THEME_KEY, 'dark')
    const { sent } = serve()
    const { client, user } = await open()
    await screen.findByText('Acme Ltd')
    toast.success('Saved.')
    await user.click(screen.getByRole('button', { name: 'Sign out' }))

    expect(await signInScreen()).toBeVisible()
    expect(screen.queryByText('Acme Ltd')).not.toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    await waitFor(() => expect(client.getQueryCache().getAll()).toHaveLength(0))
    expect(localStorage.getItem('accountable.session')).toBeNull()
    expect(localStorage.getItem(THEME_KEY)).toBe('dark')
    // This browser only: the person's other devices stay signed in.
    expect(sent.some((call) => call.url.includes('/logout?scope=local'))).toBe(true)
  })

  it('CPL-2 and AUTH-6 forgets the Copilot conversation', async () => {
    storeSession()
    serve()
    const { user } = await open()
    await user.click(await screen.findByRole('button', { name: 'Ask the Copilot' }))
    expect(screen.getByText('About Acme')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Sign out' }))
    await signInScreen()
    await user.type(screen.getByLabelText('Email'), 'kim.ode@example.com')
    await user.type(screen.getByLabelText('Password'), TEST_PASSWORD)
    await user.click(screen.getByRole('button', { name: 'Sign in' }))

    await screen.findByRole('button', { name: 'Ask the Copilot' })
    expect(screen.queryByText('About Acme')).not.toBeInTheDocument()
  })

  it('AUTH-6 works when the sign-in service cannot be reached', async () => {
    storeSession()
    serve({ supabase: 'is down' })
    const { user } = await open()
    await screen.findByText('Acme Ltd')
    await user.click(screen.getByRole('button', { name: 'Sign out' }))
    expect(await signInScreen()).toBeVisible()
    await waitFor(() => expect(localStorage.getItem('accountable.session')).toBeNull())
  })
})

describe('an answer that arrives after the next sign-in', () => {
  it('AUTH-5 a refusal of a call from the earlier sign-in leaves the new one alone', async () => {
    storeSession()
    const late = heldAnswer()
    serve({ api: (url) => (url === '/api/slow' ? late.promise : json({ name: 'Acme Ltd' })) })
    const { user, api } = await open()
    await screen.findByText('Acme Ltd')
    const slow = api.get('/slow')

    await user.click(screen.getByRole('button', { name: 'Sign out' }))
    await signInScreen()
    await fillIn(user, TEST_PASSWORD)
    await screen.findByText('Acme Ltd')
    await act(async () => {
      late.give(json({ detail: 'Sign in first.' }, 401))
      await expect(slow).rejects.toMatchObject({ status: 401 })
    })

    expect(screen.getByText('Acme Ltd')).toBeVisible()
    expect(localStorage.getItem('accountable.session')).toContain('new-token')
  })

  it('AUTH-6 a sign-out that finishes late keeps the new sign-in', async () => {
    storeSession()
    const late = heldAnswer()
    const { sent } = serve({ logout: () => late.promise })
    const { user, signOut } = await open()
    await screen.findByText('Acme Ltd')

    let leaving!: Promise<void>
    act(() => {
      leaving = signOut()
    })
    await signInScreen()
    await waitFor(() => expect(sent.some((call) => call.url.includes('/logout'))).toBe(true))
    await fillIn(user, TEST_PASSWORD)
    await screen.findByText('Acme Ltd')
    await act(async () => {
      late.give(new Response(null, { status: 204 }))
      await leaving
    })

    expect(screen.getByText('Acme Ltd')).toBeVisible()
    expect(localStorage.getItem('accountable.session')).toContain('new-token')
  })
})
