import { mkdirSync } from 'node:fs'
import type { APIRequestContext } from '@playwright/test'
import { expect, test } from './fixtures'
import { getJson } from './helpers/api'

/**
 * Opens every screen at the two sizes of the by-eye pass and saves a full-page picture of each to `test-results/screens/`.
 * It asserts nothing about the look: the pictures are for a person to read against the brand and the mockups (QUA-1).
 * The shared fixture still fails a test on any console error, so each screen is also checked for a clean console at both sizes (QUA-5).
 */
const SIZES = [
  { width: 1280, height: 720 },
  { width: 1440, height: 900 },
]

async function screens(request: APIRequestContext) {
  const [organizations, contacts, deals] = await Promise.all([
    getJson<{ id: number }[]>(request, '/organizations'),
    getJson<{ id: number }[]>(request, '/contacts'),
    getJson<{ id: number }[]>(request, '/deals'),
  ])
  return [
    { file: 'dashboard', path: '/', ready: 'Dashboard' },
    { file: 'organizations', path: '/organizations', ready: 'Organizations' },
    { file: 'contacts', path: '/contacts', ready: 'Contacts' },
    { file: 'deals', path: '/deals', ready: 'Deals' },
    { file: 'pipeline', path: '/pipeline', ready: 'Pipeline' },
    { file: 'organization-page', path: `/organizations/${organizations[0].id}`, ready: null },
    { file: 'contact-page', path: `/contacts/${contacts[0].id}`, ready: null },
    { file: 'deal-page', path: `/deals/${deals[0].id}`, ready: null },
  ]
}

for (const size of SIZES) {
  test.describe(`at ${size.width} by ${size.height}`, () => {
    test.use({ viewport: size })

    test(`QUA-1 and QUA-5 every screen opens at ${size.width} by ${size.height} with a clean console, and a picture of each is saved`, async ({ page, request }) => {
      mkdirSync('test-results/screens', { recursive: true })
      for (const screen of await screens(request)) {
        await page.goto(screen.path)
        const title = screen.ready ? page.getByRole('heading', { level: 1, name: screen.ready }) : page.getByRole('heading', { level: 1 })
        await expect(title, screen.file).toBeVisible()
        // Wait until nothing is loading, and the charts and the cards are drawn.
        await expect(page.getByRole('status')).toHaveCount(0)
        if (screen.file === 'dashboard') await expect(page.getByTestId('revenue-line')).toBeVisible()
        if (screen.file === 'pipeline') await expect(page.locator('[data-deal]').first()).toBeVisible()
        await expect(page.getByRole('alert')).toHaveCount(0)
        await page.screenshot({ path: `test-results/screens/${size.width}x${size.height}-${screen.file}.png`, fullPage: true })
      }
    })
  })
}
