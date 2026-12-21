import { expect, test as base } from '@playwright/test'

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

/**
 * The shared `test` object. It fails a test on any console error or warning, page error, failed
 * request, or request to a host other than localhost (the last one proves the fonts load offline).
 * Before each test it also reloads the sample data through `POST /api/test/reset`.
 */
export const test = base.extend<{ guard: Guard }>({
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
