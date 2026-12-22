import { SESSION_KEY } from '../features/auth/session'

export const TEST_PASSWORD = 'sam-test-password'

/** What Supabase answers to a sign-in that works, and what the browser then keeps. */
export function supabaseSession(email = 'sam.lee@example.com', expiresInSeconds = 3600) {
  return {
    access_token: `token-of-${email}`,
    refresh_token: 'test-refresh-token',
    token_type: 'bearer',
    expires_in: expiresInSeconds,
    expires_at: Math.floor(Date.now() / 1000) + expiresInSeconds,
    user: { id: email, email, aud: 'authenticated' },
  }
}

/** As in a browser where this person signed in earlier. */
export function storeSession(email?: string, expiresInSeconds?: number) {
  localStorage.setItem(SESSION_KEY, JSON.stringify(supabaseSession(email, expiresInSeconds)))
}
