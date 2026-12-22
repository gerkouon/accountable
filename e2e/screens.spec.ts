import { mkdirSync } from 'node:fs'
import type { APIRequestContext, Page } from '@playwright/test'
import { expect, test } from './fixtures'
import { getJson } from './helpers/api'
import { accountButton, chooseDark, expectMode } from './helpers/theme'

/**
 * Opens every screen at the two sizes of the by-eye pass and saves a full-page picture of each to `test-results/screens/`, then the
 * dashboard and the pipeline again in dark mode.
 * It asserts nothing about the look: the pictures are for a person to read against the brand and the mockups (QUA-1).
 * The shared fixture still fails a test on any console error, so each screen is also checked for a clean console at both sizes (QUA-5).
 */
const SIZES = [
  { width: 1280, height: 720 },
  { width: 1440, height: 900 },
]

type Screen = Awaited<ReturnType<typeof screens>>[number]

/** Waits until nothing is loading, and the charts and the cards are drawn, then saves the picture. */
async function picture(page: Page, screen: Screen, file: string) {
  await page.goto(screen.path)
  const title = screen.ready ? page.getByRole('heading', { level: 1, name: screen.ready }) : page.getByRole('heading', { level: 1 })
  await expect(title, screen.file).toBeVisible()
  await expect(page.getByRole('status')).toHaveCount(0)
  if (screen.file === 'dashboard') await expect(page.getByTestId('revenue-line')).toBeVisible()
  if (screen.file === 'pipeline') await expect(page.locator('[data-deal]').first()).toBeVisible()
  await expect(page.getByRole('alert')).toHaveCount(0)
  await page.screenshot({ path: `test-results/screens/${file}.png`, fullPage: true })
}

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

test.describe('signed out', () => {
  test.use({ signedIn: false })

  test('QUA-5 the sign-in screen opens with a clean console, and a picture of it is saved', async ({ page }) => {
    mkdirSync('test-results/screens', { recursive: true })
    await page.goto('/')
    await expect(page.getByRole('heading', { level: 1, name: 'Sign in' })).toBeVisible()
    await page.screenshot({ path: 'test-results/screens/sign-in.png' })
  })
})

for (const size of SIZES) {
  test.describe(`at ${size.width} by ${size.height}`, () => {
    test.use({ viewport: size })

    test(`QUA-1 and QUA-5 every screen opens at ${size.width} by ${size.height} with a clean console, and a picture of each is saved`, async ({ page, request }) => {
      mkdirSync('test-results/screens', { recursive: true })
      const all = await screens(request)
      for (const screen of all) await picture(page, screen, `${size.width}x${size.height}-${screen.file}`)

      await page.goto('/')
      await page.getByRole('combobox').fill('a')
      await expect(page.getByRole('option').first()).toBeVisible()
      await page.screenshot({ path: `test-results/screens/${size.width}x${size.height}-search-results.png` })

      await page.goto('/')
      await accountButton(page).click()
      await expect(page.getByRole('menu')).toContainText('sam.lee@example.com')
      await page.screenshot({ path: `test-results/screens/${size.width}x${size.height}-account-menu.png` })

      await chooseDark(page)
      for (const screen of all.filter(({ file }) => file === 'dashboard' || file === 'pipeline')) {
        await picture(page, screen, `${size.width}x${size.height}-${screen.file}-dark`)
        await expectMode(page, 'dark')
      }
    })
  })
}
