import { expect, test as base, type PlaywrightWorkerArgs } from '@playwright/test'

/** A person of the stand-in sign-in (backend/app/auth/standin.py). */
export const SAM = { email: 'sam.lee@example.com', password: 'sam-test-password' }

export const SESSION_KEY = 'accountable.session'

type Session = { access_token: string }

async function signInAsSam(playwright: PlaywrightWorkerArgs['playwright'], baseURL: string): Promise<Session> {
  const context = await playwright.request.newContext({ baseURL })
  const response = await context.post('/api/test/auth/v1/token?grant_type=password', { data: SAM })
  expect(response.ok(), 'The stand-in sign-in answers').toBeTruthy()
  const session = (await response.json()) as Session
  await context.dispose()
  return session
}

/** Hosts the app may talk to. Anything else means something loads from the internet. */
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1'])

export type Guard = {
  /**
   * Lets one test expect a console message, such as the line Chrome logs for a 409 or 422 answer.
   * Everything else still fails the test.
   */
  allowConsole(pattern: RegExp): void
  readonly allowed: RegExp[]
}

type Fixtures = {
  guard: Guard
  /** Set to false for a test that starts at the sign-in screen: `test.use({ signedIn: false })`. */
  signedIn: boolean
  session: Session
}

/**
 * The shared `test` object. It fails a test on any console error or warning, page error, failed
 * request, or request to a host other than localhost (the last one proves the fonts load offline).
 * Before each test it also reloads the sample data through `POST /api/test/reset`, and the browser
 * and `request` start signed in as Sam Lee.
 */
export const test = base.extend<Fixtures>({
  signedIn: [true, { option: true }],

  session: async ({ playwright, baseURL }, use) => {
    await use(await signInAsSam(playwright, baseURL!))
  },

  // Put in the browser once, as after an earlier visit, so that signing out in a test stays signed out.
  storageState: async ({ signedIn, session, baseURL }, use) => {
    const localStorage = [{ name: SESSION_KEY, value: JSON.stringify(session) }]
    await use({ cookies: [], origins: signedIn ? [{ origin: baseURL!, localStorage }] : [] })
  },

  request: async ({ playwright, baseURL, session }, use) => {
    const headers = { Authorization: `Bearer ${session.access_token}` }
    const context = await playwright.request.newContext({ baseURL, extraHTTPHeaders: headers })
    await use(context)
    await context.dispose()
  },

  guard: async ({}, use) => {
    const allowed: RegExp[] = []
    await use({ allowed, allowConsole: (pattern) => void allowed.push(pattern) })
  },

  page: async ({ page, guard, request }, use) => {
    const reset = await request.post('/api/test/reset')
    expect(reset.ok(), 'The test reset endpoint answers').toBeTruthy()

    const problems: string[] = []

    page.on('console', (message) => {
      if (message.type() !== 'error' && message.type() !== 'warning') return
      if (guard.allowed.some((pattern) => pattern.test(message.text()))) return
      problems.push(`console ${message.type()}: ${message.text()}`)
    })
    page.on('pageerror', (error) => problems.push(`page error: ${error.message}`))
    page.on('requestfailed', (request) => {
      const failure = request.failure()?.errorText ?? 'failed'
      // A fetch cut off by a reload or a navigation is not a fault of the app.
      if (failure === 'net::ERR_ABORTED') return
      problems.push(`request failed: ${request.method()} ${request.url()} (${failure})`)
    })
    page.on('request', (request) => {
      const url = new URL(request.url())
      if (['data:', 'blob:', 'about:'].includes(url.protocol)) return
      if (!LOCAL_HOSTS.has(url.hostname)) problems.push(`outside request: ${request.url()}`)
    })

    await use(page)
    expect(problems, 'The page logged problems').toEqual([])
  },
})

export { expect }
