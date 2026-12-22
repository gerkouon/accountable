import { useQueryClient } from '@tanstack/react-query'
import { Fragment, useEffect, type ReactNode } from 'react'
import { toast } from '../../lib/toast'
import { useSignIn } from './session'
import { SignInScreen } from './SignInScreen'

/**
 * Nothing behind this shows, or calls the server, without a sign-in (AUTH-1). The address is left alone, so after
 * signing in the page that was asked for opens.
 */
export function AuthGate({ children }: { children: ReactNode }) {
  const signIn = useSignIn()
  const client = useQueryClient()
  const email = signIn.status === 'signedIn' ? signIn.email : null

  // Nothing loaded or said for one person is left for the next (AUTH-6).
  useEffect(() => toast.clear(), [email])
  useEffect(() => {
    if (email === null) return
    return () => client.clear()
  }, [client, email])

  if (signIn.status === 'loading') return null
  if (signIn.status === 'signedOut') return <SignInScreen message={signIn.message} />
  return <Fragment key={signIn.email}>{children}</Fragment>
}
