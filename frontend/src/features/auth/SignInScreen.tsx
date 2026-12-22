import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { Button } from '../../components/Button'
import { TextField } from '../../components/fields'
import { LogoTile } from '../../components/LogoTile'
import { Panel } from '../../components/Panel'
import { usePageTitle } from '../../lib/usePageTitle'
import { signIn } from './session'

const schema = z.object({
  email: z.string().trim().min(1, 'Enter your email address.'),
  password: z.string().min(1, 'Enter your password.'),
})

/** The only thing on screen when nobody is signed in: no rail and no top bar (AUTH-1). */
export function SignInScreen({ message }: { message?: string }) {
  usePageTitle('Sign in')
  const [refusal, setRefusal] = useState<string | null>(null)
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<z.infer<typeof schema>>({ resolver: zodResolver(schema), defaultValues: { email: '', password: '' } })

  const submit = handleSubmit(async ({ email, password }) => {
    setRefusal(null)
    try {
      await signIn(email, password)
    } catch (failure) {
      setRefusal((failure as Error).message)
    }
  })

  const notice = refusal ?? message
  return (
    <main className="grid min-h-screen place-items-center px-4 py-8">
      <Panel className="w-[400px] max-w-full">
        <LogoTile className="mb-4" />
        <h1 className="type-title">Sign in</h1>
        <p className="type-sub mt-0.5 text-muted">Use the email and password your team set up for you.</p>
        <form onSubmit={submit} noValidate className="mt-5 grid gap-4">
          <TextField
            label="Email"
            type="email"
            autoComplete="username"
            error={errors.email?.message}
            {...register('email')}
          />
          <TextField
            label="Password"
            type="password"
            autoComplete="current-password"
            error={errors.password?.message}
            {...register('password')}
          />
          {notice ? (
            <p
              role="alert"
              className="rounded-input bg-tint-raspberry px-3 py-2.5 text-[13px] leading-[18px] font-medium"
            >
              {notice}
            </p>
          ) : null}
          <Button type="submit" className="w-full" disabled={isSubmitting}>
            Sign in
          </Button>
        </form>
      </Panel>
    </main>
  )
}
