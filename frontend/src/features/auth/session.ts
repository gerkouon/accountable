/**
 * The sign-in, kept by Supabase's own auth library (AUTH-2, AUTH-5). This browser holds it, the library renews it,
 * and everything else asks here who is signed in.
 */
import { AuthClient, isAuthRetryableFetchError, type Session } from '@supabase/auth-js'
import { useSyncExternalStore } from 'react'

export const SESSION_KEY = 'accountable.session'
export const WRONG_PASSWORD = 'The email or password is wrong.'
export const SIGN_IN_UNREACHABLE = "Can't reach the sign-in service. Check your internet connection and try again."
export const SIGN_IN_ENDED = 'Your sign-in has ended. Sign in again.'

export type SignInState =
  { status: 'loading' } | { status: 'signedIn'; email: string } | { status: 'signedOut'; message?: string }

let state: SignInState = { status: 'loading' }
let client: InstanceType<typeof AuthClient> | null = null
const listeners = new Set<() => void>()

function show(next: SignInState) {
  state = next
  listeners.forEach((listener) => listener())
}

function follow(session: Session | null, hadSignIn: boolean) {
  if (session) show({ status: 'signedIn', email: session.user.email ?? '' })
  else if (state.status === 'signedIn') show({ status: 'signedOut', message: SIGN_IN_ENDED })
  else if (state.status === 'loading') show({ status: 'signedOut', message: hadSignIn ? SIGN_IN_ENDED : undefined })
}

function auth(): InstanceType<typeof AuthClient> {
  if (client) return client
  // Read first: the library removes a sign-in it can't renew, and the person should hear that it ended.
  const hadSignIn = localStorage.getItem(SESSION_KEY) !== null
  client = new AuthClient({
    url: `${__SUPABASE_URL__}/auth/v1`,
    headers: { apikey: __SUPABASE_PUBLISHABLE_KEY__ },
    storageKey: SESSION_KEY,
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: false,
  })
  client.onAuthStateChange((_event, session) => follow(session, hadSignIn))
  return client
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  auth()
  return () => listeners.delete(listener)
}

export function useSignIn(): SignInState {
  return useSyncExternalStore(subscribe, () => state)
}

/** Throws an `Error` whose message is ready to show. */
export async function signIn(email: string, password: string): Promise<void> {
  const { error } = await auth().signInWithPassword({ email, password })
  // Supabase answers 400 to a wrong email or password. Anything else means it could not do its job.
  if (error) throw new Error(error.status === 400 ? WRONG_PASSWORD : SIGN_IN_UNREACHABLE)
}

/** The token to send with a call. Throws when it has run out and can't be renewed just now. */
export async function accessToken(): Promise<string | undefined> {
  const { data, error } = await auth().getSession()
  if (error && isAuthRetryableFetchError(error)) throw error
  return data.session?.access_token
}

async function forgetSignIn() {
  // Whatever goes wrong in the library, the sign-in is still removed below.
  await auth()
    .signOut({ scope: 'local' })
    .catch(() => undefined)
  // The library keeps a sign-in it can't renew for lack of a network. Signing out must not.
  localStorage.removeItem(SESSION_KEY)
}

/** AUTH-6. The sign-in screen shows at once, without waiting for Supabase. */
export async function signOut(): Promise<void> {
  show({ status: 'signedOut' })
  await forgetSignIn()
}

/** The server refused the sign-in, so it is over (AUTH-5). */
export async function endSession(): Promise<void> {
  if (state.status === 'signedIn') show({ status: 'signedOut', message: SIGN_IN_ENDED })
  await forgetSignIn()
}
