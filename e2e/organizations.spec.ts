import type { Page } from '@playwright/test'
import { expect, test } from './fixtures'
import { getJson } from './helpers/api'

type Organization = {
  id: number
  name: string
  industry: string | null
  website: string | null
  contact_count: number
  open_deal_count: number
}

/** The toast, found inside the notifications region so the screen-reader copy isn't counted twice. */
const toast = (page: Page, message: string) => page.getByRole('region', { name: /Notifications/ }).getByText(message)

const names = (page: Page) => page.locator('tbody tr td:first-child').allInnerTexts()
const countText = (page: Page, text: string) => page.getByText(text, { exact: true })

const byName = (a: Organization, b: Organization) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' })

test('TBL-1 the table shows the count, a search box, an add button, and edit and delete on each row', async ({ page, request }) => {
  const organizations = await getJson<Organization[]>(request, '/organizations')
  await page.goto('/organizations')
  await expect(page.getByRole('heading', { level: 1, name: 'Organizations' })).toBeVisible()
  await expect(countText(page, `${organizations.length} organizations`)).toBeVisible()
  await expect(page.getByRole('searchbox', { name: 'Search organizations' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Add organization' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Edit Harbour Logistics' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Delete Harbour Logistics' })).toBeVisible()
  expect(await page.locator('tbody tr').count()).toBe(organizations.length)
})

test('TBL-3 the table starts sorted by name, and a click on a heading sorts by it and then reverses', async ({ page, request }) => {
  const organizations = await getJson<Organization[]>(request, '/organizations')
  await page.goto('/organizations')

  const byNameAsc = [...organizations].sort(byName).map((organization) => organization.name)
  await expect.poll(() => names(page)).toEqual(byNameAsc)

  await page.getByRole('button', { name: 'Name' }).click()
  await expect.poll(() => names(page)).toEqual([...byNameAsc].reverse())

  // Contacts sorts as a number, so 10 would come after 9, never after 1.
  const contactCounts = async () => (await page.locator('tbody tr td:nth-child(4)').allInnerTexts()).map(Number)
  const expected = organizations.map((organization) => organization.contact_count)
  await page.getByRole('button', { name: 'Contacts' }).click()
  await expect.poll(contactCounts).toEqual([...expected].sort((a, b) => a - b))
  await page.getByRole('button', { name: 'Contacts' }).click()
  await expect.poll(contactCounts).toEqual([...expected].sort((a, b) => b - a))
})

test('TBL-3 an organization without a website goes last, whichever way Website is sorted', async ({ page, request }) => {
  const organizations = await getJson<Organization[]>(request, '/organizations')
  const without = organizations.filter((organization) => !organization.website)
  expect(without.length, 'The sample data has an organization without a website').toBeGreaterThan(0)
  await page.goto('/organizations')

  const websites = () => page.locator('tbody tr td:nth-child(3)').allInnerTexts()
  const lastCells = async () => (await websites()).slice(-without.length)

  await page.getByRole('button', { name: 'Website' }).click()
  await expect.poll(lastCells).toEqual(without.map(() => '–'))
  await page.getByRole('button', { name: 'Website' }).click()
  await expect.poll(lastCells).toEqual(without.map(() => '–'))
})

test('TBL-2 search ignores case, needs every word, and the count says Showing N of 24', async ({ page, request }) => {
  const organizations = await getJson<Organization[]>(request, '/organizations')
  await page.goto('/organizations')
  const search = page.getByRole('searchbox', { name: 'Search organizations' })

  await search.fill('AGRICULTURE')
  const agriculture = organizations.filter((organization) => organization.industry === 'Agriculture')
  await expect(countText(page, `Showing ${agriculture.length} of ${organizations.length}`)).toBeVisible()
  await expect.poll(() => names(page)).toEqual(agriculture.sort(byName).map((organization) => organization.name))

  // Two words, from two different columns: the name and the industry.
  await search.fill('green agriculture')
  await expect.poll(() => names(page)).toEqual(['Green Valley Growers'])

  await search.fill('nothing like this')
  await expect(page.getByText('Nothing matches "nothing like this".')).toBeVisible()
  await page.getByRole('button', { name: 'Clear search' }).click()
  await expect(countText(page, `${organizations.length} organizations`)).toBeVisible()
})

test('TBL-4 the search and the sort live in the address, and Back returns to the earlier view', async ({ page }) => {
  await page.goto('/organizations')
  await page.getByRole('button', { name: 'Industry' }).click()
  await expect(page).toHaveURL(/\/organizations\?sort=industry$/)
  // The address changes just before the table redraws, and a click reverses what the table shows.
  await expect(page.getByRole('columnheader', { name: 'Industry' })).toHaveAttribute('aria-sort', 'ascending')
  await page.getByRole('button', { name: 'Industry' }).click()
  await expect(page).toHaveURL(/sort=industry&dir=desc$/)

  await page.getByRole('searchbox', { name: 'Search organizations' }).fill('harbour')
  await expect(page).toHaveURL(/q=harbour/)

  // The same address opens the same view.
  await page.reload()
  await expect(page.getByRole('searchbox', { name: 'Search organizations' })).toHaveValue('harbour')
  await expect(page.getByRole('columnheader', { name: 'Industry' })).toHaveAttribute('aria-sort', 'descending')
  expect(await names(page)).toEqual(['Harbour Logistics'])

  // Typing replaced one history entry, so Back goes to the sort, not to a half-typed word.
  await page.goBack()
  // Ascending is the default, so the address leaves it out.
  await expect(page).toHaveURL(/\/organizations\?sort=industry$/)
})

test('TBL-5 searching and sorting send no request to the server', async ({ page, request }) => {
  const organizations = await getJson<Organization[]>(request, '/organizations')
  const matching = organizations.filter((organization) => `${organization.name} ${organization.industry} ${organization.website}`.toLowerCase().includes('logistics'))
  await page.goto('/organizations')
  await expect(page.getByText('24 organizations', { exact: true })).toBeVisible()

  const requests: string[] = []
  page.on('request', (request) => {
    if (new URL(request.url()).pathname.startsWith('/api')) requests.push(`${request.method()} ${request.url()}`)
  })

  await page.getByRole('searchbox', { name: 'Search organizations' }).fill('logistics')
  await expect(page.getByText(`Showing ${matching.length} of 24`, { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Industry' }).click()
  await page.getByRole('button', { name: 'Contacts' }).click()
  await page.getByRole('searchbox', { name: 'Search organizations' }).fill('')
  await expect(page.getByText('24 organizations', { exact: true })).toBeVisible()

  expect(requests).toEqual([])
})

test('TBL-6 a click on a row opens the record, and the edit and delete buttons do not', async ({ page }) => {
  await page.goto('/organizations')

  await page.getByRole('button', { name: 'Edit Harbour Logistics' }).click()
  await expect(page.getByRole('dialog', { name: 'Edit Harbour Logistics' })).toBeVisible()
  await expect(page).toHaveURL(/\/organizations$/)
  await page.keyboard.press('Escape')

  await page.getByRole('button', { name: 'Delete Harbour Logistics' }).click()
  await expect(page.getByRole('dialog', { name: 'Delete Harbour Logistics?' })).toBeVisible()
  await expect(page).toHaveURL(/\/organizations$/)
  await page.getByRole('button', { name: 'Cancel' }).click()

  // Any other part of the row opens the record.
  await page.getByRole('row', { name: /Harbour Logistics/ }).getByText('Logistics', { exact: true }).click()
  await expect(page).toHaveURL(/\/organizations\/\d+$/)
  await expect(page.getByRole('heading', { level: 1, name: 'Harbour Logistics' })).toBeVisible()
  await expect(page).toHaveTitle('Harbour Logistics · Accountable')
})

test('TBL-9 and RUN-3 adding an organization shows a toast, a row, and survives a reload', async ({ page }) => {
  await page.goto('/organizations')
  await page.getByRole('button', { name: 'Add organization' }).click()

  const dialog = page.getByRole('dialog', { name: 'Add organization' })
  // Required name, and a bad website, give their messages next to the fields and keep the dialog open.
  await dialog.getByLabel('Website').fill('not a site')
  await dialog.getByRole('button', { name: 'Save' }).click()
  await expect(dialog.getByText('Enter a name.')).toBeVisible()
  await expect(dialog.getByText('Enter a valid web address.')).toBeVisible()
  await expect(dialog.getByLabel('Name')).toHaveAttribute('aria-invalid', 'true')

  await dialog.getByLabel('Name').fill('Zeta Test Works')
  await dialog.getByLabel('Website').fill('zetatest.example')
  await dialog.getByLabel('Industry').fill('Testing')
  await dialog.getByLabel('Notes').fill('Added by the end-to-end test.')
  await dialog.getByRole('button', { name: 'Save' }).click()

  await expect(toast(page, 'Organization added.')).toBeVisible()
  await expect(dialog).toBeHidden()
  await expect(page.getByRole('link', { name: 'Zeta Test Works' })).toBeVisible()
  await expect(countText(page, '25 organizations')).toBeVisible()

  await page.reload()
  await expect(page.getByRole('link', { name: 'Zeta Test Works' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'zetatest.example' })).toHaveAttribute('href', 'https://zetatest.example')
  await expect(countText(page, '25 organizations')).toBeVisible()
})

test('TBL-9 and RUN-3 editing an organization shows a toast and survives a reload', async ({ page }) => {
  await page.goto('/organizations')
  await page.getByRole('button', { name: 'Edit Harbour Logistics' }).click()

  const dialog = page.getByRole('dialog', { name: 'Edit Harbour Logistics' })
  // The form starts from the record's own values, and lists the industries already in use.
  await expect(dialog.getByLabel('Name')).toHaveValue('Harbour Logistics')
  await expect(dialog.getByLabel('Industry')).toHaveValue('Logistics')
  await expect(dialog.locator('datalist option[value="Agriculture"]')).toHaveCount(1)

  await dialog.getByLabel('Name').fill('Harbour Freight')
  await dialog.getByLabel('Industry').fill('')
  await dialog.getByRole('button', { name: 'Save' }).click()
  await expect(toast(page, 'Organization saved.')).toBeVisible()

  await page.reload()
  const row = page.getByRole('row', { name: /Harbour Freight/ })
  await expect(row).toBeVisible()
  // An industry cleared in the form is saved as nothing, and shows as a dash.
  await expect(row.getByLabel('None').first()).toBeVisible()
  await expect(page.getByRole('link', { name: 'Harbour Logistics' })).toHaveCount(0)
})

test('TBL-9 Escape and Cancel close the form without saving', async ({ page }) => {
  await page.goto('/organizations')
  await page.getByRole('button', { name: 'Add organization' }).click()
  const dialog = page.getByRole('dialog', { name: 'Add organization' })
  await dialog.getByLabel('Name').fill('Never saved')
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await page.getByRole('button', { name: 'Add organization' }).click()
  await expect(dialog.getByLabel('Name')).toHaveValue('')
  await dialog.getByRole('button', { name: 'Cancel' }).click()
  await expect(dialog).toBeHidden()
  await expect(page.getByText('24 organizations', { exact: true })).toBeVisible()
})

test('RUL-1 deleting from the table counts what goes with it, then removes it, and survives a reload', async ({ page, request }) => {
  const organizations = await getJson<Organization[]>(request, '/organizations')
  const target = organizations.find((organization) => organization.name === 'Harbour Logistics')!
  const detail = await getJson<{ contacts: unknown[]; deals: unknown[] }>(request, `/organizations/${target.id}`)

  await page.goto('/organizations')
  await page.getByRole('button', { name: 'Delete Harbour Logistics' }).click()
  const dialog = page.getByRole('dialog', { name: 'Delete Harbour Logistics?' })
  await expect(dialog).toContainText(`${detail.contacts.length} contacts, ${detail.deals.length} deals and`)
  await expect(dialog).toContainText("This can't be undone.")
  await dialog.getByRole('button', { name: 'Delete' }).click()

  await expect(toast(page, 'Organization deleted.')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Harbour Logistics' })).toHaveCount(0)
  await expect(countText(page, '23 organizations')).toBeVisible()

  await page.reload()
  await expect(countText(page, '23 organizations')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Harbour Logistics' })).toHaveCount(0)
  expect((await request.get(`/api/organizations/${target.id}`)).status()).toBe(404)
})

test('DET-4 the record page shows the organization, its contacts and its deals', async ({ page }) => {
  await page.goto('/organizations')
  await page.getByRole('link', { name: 'Harbour Logistics' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Harbour Logistics' })).toBeVisible()

  const contacts = page.getByRole('region', { name: 'Contacts' })
  await expect(contacts.getByRole('link', { name: 'Sam Lee' })).toBeVisible()
  await expect(contacts.getByText('Customer')).toBeVisible()

  const deals = page.getByRole('region', { name: 'Deals' })
  await expect(deals.getByRole('link', { name: 'Fleet tracking' })).toBeVisible()
  await expect(deals.getByText('USD 48,000')).toBeVisible()
  await expect(deals.getByText('Won', { exact: true })).toBeVisible()
})

test('DET-4 deleting from the record page returns to the table', async ({ page }) => {
  await page.goto('/organizations')
  await page.getByRole('link', { name: 'Ironwood Builders' }).click()
  await page.getByRole('button', { name: 'Delete', exact: true }).click()
  await page.getByRole('dialog', { name: 'Delete Ironwood Builders?' }).getByRole('button', { name: 'Delete' }).click()

  await expect(page).toHaveURL(/\/organizations$/)
  await expect(toast(page, 'Organization deleted.')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Ironwood Builders' })).toHaveCount(0)
})

test('DET-4 editing from the record page updates the page', async ({ page }) => {
  await page.goto('/organizations')
  await page.getByRole('link', { name: 'Kestrel Packaging' }).click()
  await page.getByRole('button', { name: 'Edit', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Edit Kestrel Packaging' })
  await dialog.getByLabel('Name').fill('Kestrel Packaging Group')
  await dialog.getByRole('button', { name: 'Save' }).click()
  await expect(toast(page, 'Organization saved.')).toBeVisible()
  await expect(page.getByRole('heading', { level: 1, name: 'Kestrel Packaging Group' })).toBeVisible()
  await expect(page).toHaveTitle('Kestrel Packaging Group · Accountable')
})

test('QUA-6 a record that does not exist shows a plain message with a way back', async ({ page, guard }) => {
  // Chrome logs the 404 answer itself, and the answer is what this test is about.
  guard.allowConsole(/404/)
  await page.goto('/organizations/999999')
  await expect(page.getByRole('heading', { level: 1, name: 'Organization not found' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Go to the dashboard' })).toBeVisible()
  await expect(page).toHaveTitle('Organization not found · Accountable')
})
