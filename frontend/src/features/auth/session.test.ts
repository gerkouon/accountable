import { afterEach, describe, expect, it, vi } from 'vitest'
import { storeSession } from '../../test/session'
import { AuthClient } from '@supabase/auth-js'

afterEach(() => {
  vi.restoreAllMocks()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('session', () => {
  it('AUTH-6 signing out removes the sign-in even when the auth library fails', async () => {
    storeSession()
    vi.spyOn(AuthClient.prototype, 'signOut').mockRejectedValue(new Error('Lock not available'))
    const { signOut, SESSION_KEY } = await import('./session')

    await signOut()

    expect(localStorage.getItem(SESSION_KEY)).toBeNull()
  })

  it('AUTH-5 keeps a sign-in that cannot be renewed for lack of a network, and sends no call without it', async () => {
    storeSession('sam.lee@example.com', -60)
    const asked: string[] = []
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        asked.push(url)
        throw new TypeError('Failed to fetch')
      }),
    )
    // The library tries again for half a minute before it gives up.
    vi.useFakeTimers()
    const { api } = await import('../../api/client')
    const { SIGN_IN_UNREACHABLE } = await import('./session')

    const outcome = api.get('/things').catch((error: Error) => error.message)
    await vi.advanceTimersByTimeAsync(60_000)

    await expect(outcome).resolves.toBe(SIGN_IN_UNREACHABLE)
    expect(asked.filter((url) => url.startsWith('/api'))).toHaveLength(0)
    expect(localStorage.getItem('accountable.session')).not.toBeNull()
  })
})
