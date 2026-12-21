import type { APIRequestContext, Page } from '@playwright/test'
import { expect, test } from './fixtures'
import { getJson } from './helpers/api'

/** The words the person reads when there is nothing to show (QUA-6, spec 2.7). */
const TABLES = [
  { path: '/organizations', title: 'No organizations yet', hint: 'Add your first one to start tracking who you work with.', add: 'Add organization', search: 'Search organizations' },
  { path: '/contacts', title: 'No contacts yet', hint: 'Add your first one to start keeping track of the people you work with.', add: 'Add contact', search: 'Search contacts' },
  { path: '/deals', title: 'No deals yet', hint: 'Add your first one to start tracking what you could sell.', add: 'Add deal', search: 'Search deals' },
]

/** Deleting every organization deletes its contacts, deals and activities with it (RUL-1), which leaves every table empty. */
async function emptyTheDatabase(request: APIRequestContext) {
  const organizations = await getJson<{ id: number }[]>(request, '/organizations')
  for (const organization of organizations) {
    const answer = await request.delete(`/api/organizations/${organization.id}`)
    expect(answer.ok(), `Deleting organization ${organization.id}`).toBeTruthy()
  }
  for (const table of ['organizations', 'contacts', 'deals']) expect(await getJson<unknown[]>(request, `/${table}`)).toEqual([])
}

const heading = (page: Page, name: string) => page.getByRole('heading', { level: 1, name })

for (const table of TABLES) {
  test(`QUA-6 the ${table.path.slice(1)} table with no records says so, and its add button works`, async ({ page, request }) => {
    await emptyTheDatabase(request)
    await page.goto(table.path)
    await expect(page.getByText(table.title, { exact: true })).toBeVisible()
    await expect(page.getByText(table.hint, { exact: true })).toBeVisible()
    await expect(page.getByRole('table')).toHaveCount(0)
    // The button in the middle of the message and the one in the page header both open the form.
    await page.getByRole('button', { name: table.add }).last().click()
    await expect(page.getByRole('dialog', { name: table.add })).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toBeHidden()
  })

  test(`QUA-6 and 2.7 a search with no results in ${table.path.slice(1)} names the search, and Clear search brings the rows back`, async ({ page, request }) => {
    const total = (await getJson<unknown[]>(request, table.path)).length
    await page.goto(table.path)
    await expect(page.locator('tbody tr')).toHaveCount(total)

    await page.getByRole('searchbox', { name: table.search }).fill('zzzz')
    await expect(page.getByText('No matches', { exact: true })).toBeVisible()
    await expect(page.getByText('Nothing matches "zzzz".')).toBeVisible()
    await expect(page.locator('tbody tr')).toHaveCount(0)

    await page.getByRole('button', { name: 'Clear search' }).click()
    await expect(page.getByRole('searchbox', { name: table.search })).toHaveValue('')
    await expect(page.locator('tbody tr')).toHaveCount(total)
  })
}

test('QUA-6 a search inside a status filter says what it looked for, and Clear search keeps the filter', async ({ page, request }) => {
  const customers = (await getJson<{ status: string }[]>(request, '/contacts')).filter((contact) => contact.status === 'customer').length
  await page.goto('/contacts?status=customer')
  await expect(page.locator('tbody tr')).toHaveCount(customers)
  await page.getByRole('searchbox', { name: 'Search contacts' }).fill('zzzz')
  await expect(page.getByText('Nothing matches "zzzz".')).toBeVisible()
  await page.getByRole('button', { name: 'Clear search' }).click()
  await expect(page.locator('tbody tr')).toHaveCount(customers)
  await expect(page).toHaveURL(/status=customer/)
})

test('QUA-6 the dashboard and the pipeline with no records at all show zeros and plain messages, not a blank page', async ({ page, request }) => {
  await emptyTheDatabase(request)

  await page.goto('/')
  await expect(heading(page, 'Dashboard')).toBeVisible()
  await expect(page.getByText('No follow-ups due.')).toBeVisible()
  await expect(page.getByRole('region', { name: 'Open pipeline' })).toContainText('USD 0')
  await expect(page.getByRole('region', { name: /^Won, last/ })).toContainText('USD 0')
  await expect(page.getByRole('list', { name: 'Recent activity' }).getByRole('listitem')).toHaveCount(0)

  await page.goto('/pipeline')
  await expect(heading(page, 'Pipeline')).toBeVisible()
  await expect(page.getByText('0 open deals, USD 0 in play')).toBeVisible()
  await expect(page.locator('section[data-stage]')).toHaveCount(6)
  for (const label of await page.locator('section[data-stage] [aria-label$=" deals"]').all()) await expect(label).toHaveText('0')
  await expect(page.getByRole('group', { name: 'Open value' })).toContainText('USD 0')
})

test('QUA-6 a record that does not exist, and a page that does not, show a plain message with a way back', async ({ page, guard }) => {
  guard.allowConsole(/404/)
  for (const [path, what] of [
    ['/organizations/999999', 'Organization'],
    ['/contacts/999999', 'Contact'],
    ['/deals/999999', 'Deal'],
    ['/organizations/abc', 'Organization'],
    ['/contacts/abc', 'Contact'],
    ['/deals/abc', 'Deal'],
    ['/no-such-page', 'Page'],
  ]) {
    await page.goto(path)
    await expect(heading(page, `${what} not found`), path).toBeVisible()
    await expect(page.getByText('The address may be wrong, or the record may have been deleted.')).toBeVisible()
    await page.getByRole('link', { name: 'Go to the dashboard' }).click()
    await expect(heading(page, 'Dashboard')).toBeVisible()
  }
})

test('QUA-6 a server error shows a plain message, and Try again loads the table', async ({ page, guard }) => {
  guard.allowConsole(/500/)
  await page.route('**/api/organizations', (route) => route.fulfill({ status: 500, contentType: 'text/plain', body: 'Internal Server Error' }))
  await page.goto('/organizations')
  const alert = page.getByRole('alert')
  await expect(alert).toContainText('Something went wrong')
  await expect(alert).toContainText('The request failed (500).')
  await expect(page.locator('tbody tr')).toHaveCount(0)

  await page.unrouteAll({ behavior: 'wait' })
  await alert.getByRole('button', { name: 'Try again' }).click()
  await expect(page.locator('tbody tr').first()).toBeVisible()
  await expect(page.getByRole('alert')).toHaveCount(0)
})

test('QUA-6 with the server stopped, the app says it cannot reach it, and Try again works once it is back', async ({ page, guard }) => {
  // With the API down, the dev server answers every /api request with 502 and some text. That is what this sends.
  guard.allowConsole(/502/)
  // Only the paths under /api. The dev server's own files, such as /src/api/client.ts, must still load.
  await page.route((url) => url.pathname.startsWith('/api/'), (route) => route.fulfill({ status: 502, contentType: 'text/plain', body: 'Bad Gateway' }))
  await page.goto('/deals')
  const alert = page.getByRole('alert')
  await expect(alert).toContainText('Something went wrong')
  await expect(alert).toContainText("Can't reach the Accountable server. Check that it is running, then reload.")

  await page.unrouteAll({ behavior: 'wait' })
  await alert.getByRole('button', { name: 'Try again' }).click()
  await expect(heading(page, 'Deals')).toBeVisible()
  await expect(page.locator('tbody tr').first()).toBeVisible()
})

test('QUA-6 a slow answer shows the loading state first, never a blank page', async ({ page }) => {
  await page.route('**/api/organizations', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1500))
    await route.continue()
  })
  await page.goto('/organizations')
  await expect(heading(page, 'Organizations')).toBeVisible()
  await expect(page.getByRole('status', { name: 'Loading' })).toBeVisible()
  await expect(page.locator('tbody tr').first()).toBeVisible()
  await expect(page.getByRole('status', { name: 'Loading' })).toHaveCount(0)
})

test('QUA-6 a slow answer on the pipeline and the dashboard shows their loading states', async ({ page }) => {
  await page.route(/\/api\/(deals|dashboard)/, async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1500))
    await route.continue()
  })
  await page.goto('/pipeline')
  await expect(page.getByRole('status', { name: 'Loading the pipeline' })).toBeVisible()
  await expect(page.locator('[data-deal]').first()).toBeVisible()

  await page.goto('/')
  await expect(page.getByRole('status').first()).toBeVisible()
  await expect(heading(page, 'Dashboard')).toBeVisible()
  await expect(page.getByRole('list', { name: 'Recent activity' })).toBeVisible()
})

for (const [what, table] of [['organization', 'organizations'], ['contact', 'contacts'], ['deal', 'deals']]) {
  test(`QUA-6 a failed background request keeps the ${what} page and what is typed in its form`, async ({ page, request, guard }) => {
    guard.allowConsole(/502/)
    const [record] = await getJson<{ id: number }[]>(request, `/${table}`)
    await page.goto(`/${table}/${record.id}`)
    await page.getByRole('button', { name: 'Edit', exact: true }).click()
    const name = page.getByRole('dialog').getByLabel(/^Name/)
    await name.fill('Half typed')

    // The server goes away, and the person comes back to the window, which asks for everything again.
    await page.route((url) => url.pathname.startsWith('/api/'), (route) => route.fulfill({ status: 502, contentType: 'text/plain', body: 'Bad Gateway' }))
    const failed = Promise.all([page.waitForResponse(/\/api\/meta$/), page.waitForResponse(new RegExp(`/api/${table}/${record.id}$`))])
    await page.evaluate(() => window.dispatchEvent(new Event('visibilitychange')))
    await failed
    await page.waitForTimeout(500) // time for the page to redraw, if it is going to

    await expect(name).toHaveValue('Half typed')
    await expect(page.getByText('Something went wrong')).toHaveCount(0)
  })
}
