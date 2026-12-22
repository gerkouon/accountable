import type { Page } from '@playwright/test'
import { SAM, SESSION_KEY, expect, test } from './fixtures'
import { getJson } from './helpers/api'
import { accountButton, expectMode, pickTheme, themeItem } from './helpers/theme'

const signInHeading = (page: Page) => page.getByRole('heading', { level: 1, name: 'Sign in' })

async function signIn(page: Page, password = SAM.password) {
  await page.getByLabel('Email').fill(SAM.email)
  await page.getByLabel('Password').fill(password)
  await page.getByRole('button', { name: 'Sign in' }).click()
}

test.describe('signed out', () => {
  test.use({ signedIn: false })

  const sections = [
    ['/', 'Dashboard'],
    ['/organizations', 'Organizations'],
    ['/contacts', 'Contacts'],
    ['/deals', 'Deals'],
    ['/pipeline', 'Pipeline'],
  ]
  for (const [path, heading] of sections) {
    test(`AUTH-1 and AUTH-2 the address ${path} asks for a sign-in, then opens`, async ({ page }) => {
      const calls: string[] = []
      page.on('request', (sent) => new URL(sent.url()).pathname.startsWith('/api/') && calls.push(sent.url()))
      await page.goto(path)
      await expect(signInHeading(page)).toBeVisible()
      await expect(page).toHaveTitle('Sign in · Accountable')
      await expect(page.getByRole('navigation', { name: 'Sections' })).toHaveCount(0)
      expect(calls).toEqual([])

      await signIn(page)
      await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible()
      expect(new URL(page.url()).pathname).toBe(path)
    })
  }

  test('AUTH-1 a record’s address asks for a sign-in, then opens that record', async ({ page, request }) => {
    for (const table of ['organizations', 'contacts', 'deals']) {
      const [record] = await getJson<{ id: number; name: string }[]>(request, `/${table}`)
      await page.evaluate(() => localStorage.clear()).catch(() => {}) // nothing to clear before the first page
      await page.goto(`/${table}/${record.id}`)
      await signIn(page)
      await expect(page.getByRole('heading', { level: 1, name: record.name })).toBeVisible()
    }
  })

  test('AUTH-2 a wrong password is refused', async ({ page, guard }) => {
    guard.allowConsole(/400 \(Bad Request\)/)
    await page.goto('/')
    await signIn(page, 'not the password')
    await expect(page.getByRole('alert')).toHaveText('The email or password is wrong.')
    await expect(signInHeading(page)).toBeVisible()
  })

  test('AUTH-2 a sign-in service that cannot be reached is named as the problem', async ({ page }) => {
    await page.route('**/api/test/auth/**', (route) => route.abort('aborted'))
    await page.goto('/')
    await signIn(page)
    await expect(page.getByRole('alert')).toHaveText(
      "Can't reach the sign-in service. Check your internet connection and try again.",
    )
  })

  test('AUTH-5 the sign-in stays after a reload', async ({ page }) => {
    await page.goto('/contacts')
    await signIn(page)
    await expect(page.getByRole('heading', { level: 1, name: 'Contacts' })).toBeVisible()
    await page.reload()
    await expect(page.getByRole('heading', { level: 1, name: 'Contacts' })).toBeVisible()
    await expect(signInHeading(page)).toHaveCount(0)
  })
})

test('AUTH-10 the menu under the initials shows who is signed in, and works by keyboard', async ({ page }) => {
  await page.goto('/')
  await expect(accountButton(page)).toHaveText('SL')
  await accountButton(page).focus()
  await page.keyboard.press('Enter')

  const menu = page.getByRole('menu')
  await expect(menu).toContainText('Sam Lee')
  await expect(menu).toContainText('sam.lee@example.com')
  await expect(themeItem(page, 'Light')).toBeFocused()
  await expect(themeItem(page, 'Light')).toBeChecked()
  await page.keyboard.press('ArrowDown')
  await expect(themeItem(page, 'Dark')).toBeFocused()

  await page.keyboard.press('Escape')
  await expect(menu).toHaveCount(0)
  await expect(accountButton(page)).toBeFocused()
})

test('AUTH-6 and THM-3 signing out shows the sign-in screen, leaves no data, and keeps the theme', async ({ page }) => {
  await page.goto('/contacts')
  await expect(page.locator('tbody tr').first()).toBeVisible()
  await pickTheme(page, 'Dark')

  await accountButton(page).focus()
  await page.keyboard.press('Enter')
  await page.keyboard.press('End')
  await expect(page.getByRole('menuitem', { name: 'Sign out' })).toBeFocused()
  await page.keyboard.press('Enter')

  await expect(signInHeading(page)).toBeVisible()
  await expect(page.getByRole('alert')).toHaveCount(0)
  await expect(page.locator('tbody')).toHaveCount(0)
  expect(await page.evaluate((key) => localStorage.getItem(key), SESSION_KEY)).toBeNull()
  await expectMode(page, 'dark')

  // Still signed out, and still dark, after a reload.
  await page.reload()
  await expect(signInHeading(page)).toBeVisible()
  await expectMode(page, 'dark')
  await signIn(page)
  await expect(page.getByRole('heading', { level: 1, name: 'Contacts' })).toBeVisible()
  await expectMode(page, 'dark')
})

test('AUTH-5 a sign-in the server refuses ends, with a message, and can be started again', async ({ page, guard }) => {
  guard.allowConsole(/401 \(Unauthorized\)/)
  await page.goto('/contacts')
  await expect(page.getByRole('heading', { level: 1, name: 'Contacts' })).toBeVisible()
  // As if the server no longer accepted it.
  await page.evaluate((key) => {
    const session = JSON.parse(localStorage.getItem(key)!)
    localStorage.setItem(key, JSON.stringify({ ...session, access_token: `${session.access_token}x` }))
  }, SESSION_KEY)
  await page.reload()

  await expect(page.getByRole('alert')).toHaveText('Your sign-in has ended. Sign in again.')
  await signIn(page)
  await expect(page.getByRole('heading', { level: 1, name: 'Contacts' })).toBeVisible()
})

test('AUTH-8 and AUTH-9 what a person adds says so, on the record, its timeline and the dashboard', async ({ page }) => {
  const added = 'Added 15 Jun 2026 by Sam Lee.'
  const save = () => page.getByRole('dialog').getByRole('button', { name: 'Save' }).click()

  await page.goto('/organizations')
  await page.getByRole('button', { name: 'Add organization' }).first().click()
  await page.getByRole('dialog').getByLabel('Name').fill('Night Shift Ltd')
  await save()
  await page.getByRole('link', { name: 'Night Shift Ltd' }).click()
  await expect(page.getByText(added)).toBeVisible()

  await page.getByRole('button', { name: 'Add contact' }).click()
  await page.getByRole('dialog').getByLabel('Name').fill('Robin Vale')
  await save()
  await page.getByRole('link', { name: 'Robin Vale' }).click()
  await expect(page.getByText(added)).toBeVisible()

  await page.getByRole('button', { name: 'Edit', exact: true }).click()
  await page.getByRole('dialog').getByLabel('Job title').fill('Night manager')
  await save()
  await expect(page.getByText('Night manager', { exact: true })).toBeVisible()

  await page.getByRole('button', { name: 'Log activity' }).click()
  await page.getByRole('dialog').getByLabel('Description').fill('Asked for a quote')
  await save()
  const entry = page.getByRole('list', { name: 'Timeline entries' }).getByRole('listitem')
  await expect(entry).toContainText(added)

  await page.getByRole('navigation', { name: 'Sections' }).getByRole('link', { name: 'Dashboard' }).click()
  const newest = page.getByRole('list', { name: 'Recent activity' }).getByRole('listitem').first()
  await expect(newest).toContainText('Asked for a quote')
  await expect(newest).toContainText(added)
})

test('AUTH-9 the sample records and entries say Sample data', async ({ page, request }) => {
  const [deal] = await getJson<{ id: number }[]>(request, '/deals')
  await page.goto(`/deals/${deal.id}`)
  await expect(page.getByText(/^Added \d+ \w+ \d{4} by Sample data\.$/).first()).toBeVisible()
  await page.goto('/')
  const rows = page.getByRole('list', { name: 'Recent activity' }).getByRole('listitem')
  await expect(rows.first()).toContainText('by Sample data.')
})
