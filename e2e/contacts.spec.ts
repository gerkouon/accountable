import type { Page } from '@playwright/test'
import { expect, test } from './fixtures'
import { getJson } from './helpers/api'

type Contact = {
  id: number
  name: string
  organization_id: number
  organization_name: string
  job_title: string | null
  email: string | null
  status: string
}

const STATUS_ORDER = ['lead', 'qualified', 'customer']

const toast = (page: Page, message: string) => page.getByRole('region', { name: /Notifications/ }).getByText(message)
const names = (page: Page) => page.locator('tbody tr td:first-child').allInnerTexts()
const count = (page: Page, text: string) => page.getByText(text, { exact: true })
const filter = (page: Page) => page.getByRole('radiogroup', { name: 'Filter by status' })

test('TBL-1 the table shows the count, a search box, an add button, and edit and delete on each row', async ({ page, request }) => {
  const contacts = await getJson<Contact[]>(request, '/contacts')
  await page.goto('/contacts')
  await expect(page.getByRole('heading', { level: 1, name: 'Contacts' })).toBeVisible()
  await expect(count(page, `${contacts.length} contacts`)).toBeVisible()
  await expect(page.getByRole('searchbox', { name: 'Search contacts' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Add contact' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Edit Sam Lee' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Delete Sam Lee' })).toBeVisible()
  expect(await page.locator('tbody tr').count()).toBe(contacts.length)
  await expect(page.getByRole('columnheader', { name: 'Name' })).toHaveAttribute('aria-sort', 'ascending')
})

test('TBL-3 status sorts in the order lead, qualified, customer, and reverses', async ({ page, request }) => {
  const contacts = await getJson<Contact[]>(request, '/contacts')
  await page.goto('/contacts')
  const statuses = async () => (await page.locator('tbody tr td:nth-child(6)').allInnerTexts()).map((text) => text.trim().toLowerCase())
  const expected = contacts.map((contact) => contact.status).sort((a, b) => STATUS_ORDER.indexOf(a) - STATUS_ORDER.indexOf(b))

  await page.getByRole('button', { name: 'Status' }).click()
  await expect.poll(statuses).toEqual(expected)
  await page.getByRole('button', { name: 'Status' }).click()
  await expect.poll(statuses).toEqual([...expected].reverse())
})

test('TBL-3 a contact without an email goes last, whichever way the column is sorted', async ({ page, request }) => {
  const contacts = await getJson<Contact[]>(request, '/contacts')
  const without = contacts.filter((contact) => !contact.email).length
  expect(without, 'The sample data has contacts without an email').toBeGreaterThan(0)
  await page.goto('/contacts')
  const lastCells = async () => (await page.locator('tbody tr td:nth-child(4)').allInnerTexts()).slice(-without)

  await page.getByRole('button', { name: 'Email' }).click()
  await expect.poll(lastCells).toEqual(Array(without).fill('–'))
  await page.getByRole('button', { name: 'Email' }).click()
  await expect.poll(lastCells).toEqual(Array(without).fill('–'))
})

test('TBL-7 the status filter shows how many contacts each status has', async ({ page, request }) => {
  const contacts = await getJson<Contact[]>(request, '/contacts')
  const countOf = (status: string) => contacts.filter((contact) => contact.status === status).length
  await page.goto('/contacts')

  await expect(filter(page).getByRole('radio', { name: `All ${contacts.length}` })).toBeVisible()
  for (const status of STATUS_ORDER) {
    const label = status[0].toUpperCase() + status.slice(1)
    await expect(filter(page).getByRole('radio', { name: `${label} ${countOf(status)}` })).toBeVisible()
  }

  await filter(page).getByRole('radio', { name: /^Customer/ }).click()
  await expect(count(page, `Showing ${countOf('customer')} of ${contacts.length}`)).toBeVisible()
  const shown = await page.locator('tbody tr td:nth-child(6)').allInnerTexts()
  expect(shown.every((text) => text.trim() === 'Customer')).toBe(true)
  expect(shown).toHaveLength(countOf('customer'))
})

test('TBL-7 the filter works together with search', async ({ page, request }) => {
  const contacts = await getJson<Contact[]>(request, '/contacts')
  const wanted = contacts.filter((contact) => contact.status === 'customer' && contact.organization_name.toLowerCase().includes('harbour'))
  expect(wanted.length, 'Harbour Logistics has a customer').toBeGreaterThan(0)
  await page.goto('/contacts')

  await filter(page).getByRole('radio', { name: /^Customer/ }).click()
  // The search finds the organization's name on a contact (TBL-2).
  await page.getByRole('searchbox', { name: 'Search contacts' }).fill('HARBOUR')
  await expect(count(page, `Showing ${wanted.length} of ${contacts.length}`)).toBeVisible()
  await expect.poll(() => names(page)).toEqual(wanted.map((contact) => contact.name).sort())

  await page.getByRole('searchbox', { name: 'Search contacts' }).fill('zzzz')
  await expect(page.getByText('Nothing matches "zzzz".')).toBeVisible()
  await page.getByRole('button', { name: 'Clear search' }).click()
  await expect(page.getByText(/^Showing \d+ of 48$/)).toBeVisible()
})

test('TBL-2 a search needs every word, and finds a contact by the name of its organization', async ({ page, request }) => {
  const contacts = await getJson<Contact[]>(request, '/contacts')
  const sam = contacts.find((contact) => contact.name === 'Sam Lee')!
  await page.goto('/contacts')
  await page.getByRole('searchbox', { name: 'Search contacts' }).fill(`sam ${sam.organization_name.split(' ')[0].toLowerCase()}`)
  await expect.poll(() => names(page)).toEqual(['Sam Lee'])
})

test('TBL-4 the filter, search and sort live in the address, and Back returns to the earlier view', async ({ page }) => {
  await page.goto('/contacts')
  await filter(page).getByRole('radio', { name: /^Customer/ }).click()
  await expect(page).toHaveURL(/\/contacts\?status=customer$/)
  await page.getByRole('button', { name: 'Organization' }).click()
  await expect(page).toHaveURL(/status=customer&sort=organization$/)
  await page.getByRole('searchbox', { name: 'Search contacts' }).fill('sam')
  await expect(page).toHaveURL(/q=sam/)

  // The same address opens the same view.
  await page.reload()
  await expect(page.getByRole('searchbox', { name: 'Search contacts' })).toHaveValue('sam')
  await expect(filter(page).getByRole('radio', { name: /^Customer/ })).toBeChecked()
  await expect(page.getByRole('columnheader', { name: 'Organization' })).toHaveAttribute('aria-sort', 'ascending')
  expect(await names(page)).toEqual(['Sam Lee'])

  // Typing replaced one history entry, so Back goes to the sort, then to the filter, then to the start.
  await page.goBack()
  await expect(page).toHaveURL(/\/contacts\?status=customer$/)
  await page.goBack()
  await expect(page).toHaveURL(/\/contacts$/)
  await expect(filter(page).getByRole('radio', { name: /^All/ })).toBeChecked()
})

test('TBL-9 and RUN-3 adding a contact shows a toast, a row, and survives a reload', async ({ page }) => {
  await page.goto('/contacts')
  await page.getByRole('button', { name: 'Add contact' }).click()
  const dialog = page.getByRole('dialog', { name: 'Add contact' })

  await dialog.getByLabel('Email').fill('not an email')
  await dialog.getByRole('button', { name: 'Save' }).click()
  await expect(dialog.getByText('Enter a name.')).toBeVisible()
  await expect(dialog.getByText('Choose an organization.')).toBeVisible()
  await expect(dialog.getByText('Enter a valid email address.')).toBeVisible()
  await expect(dialog.getByLabel('Status')).toHaveValue('lead')

  await dialog.getByLabel('Name').fill('Zoe Test')
  await dialog.getByLabel('Organization').selectOption({ label: 'Bluegate Construction' })
  await dialog.getByLabel('Job title').fill('Site manager')
  await dialog.getByLabel('Email').fill('zoe@bluegate.example')
  await dialog.getByLabel('Phone').fill('+44 20 7946 0001')
  await dialog.getByRole('button', { name: 'Save' }).click()

  await expect(toast(page, 'Contact added.')).toBeVisible()
  await expect(dialog).toBeHidden()
  const row = page.getByRole('row', { name: /Zoe Test/ })
  await expect(row).toContainText('Bluegate Construction')
  await expect(row).toContainText('Lead')
  await expect(count(page, '49 contacts')).toBeVisible()

  await page.reload()
  await expect(page.getByRole('row', { name: /Zoe Test/ })).toContainText('zoe@bluegate.example')
  await expect(count(page, '49 contacts')).toBeVisible()
})

test('TBL-9 and RUN-3 editing a contact starts from its values, shows a toast, and survives a reload', async ({ page }) => {
  await page.goto('/contacts')
  await page.getByRole('button', { name: 'Edit Priya Nair' }).click()
  const dialog = page.getByRole('dialog', { name: 'Edit Priya Nair' })
  await expect(dialog.getByLabel('Name')).toHaveValue('Priya Nair')
  await expect(dialog.getByLabel('Organization')).toHaveValue(/\d+/)
  await expect(dialog.getByLabel('Organization').locator('option:checked')).toHaveText('Harbour Logistics')

  await dialog.getByLabel('Job title').fill('Finance Director')
  await dialog.getByLabel('Status').selectOption('customer')
  await dialog.getByRole('button', { name: 'Save' }).click()
  await expect(toast(page, 'Contact saved.')).toBeVisible()

  await page.reload()
  const row = page.getByRole('row', { name: /Priya Nair/ })
  await expect(row).toContainText('Finance Director')
  await expect(row).toContainText('Customer')
})

test('RUL-9 a main contact cannot be moved to another organization, and the form says why', async ({ page, guard }) => {
  guard.allowConsole(/409/) // Chrome logs the refusal itself, and the refusal is what this test is about.
  await page.goto('/contacts')
  await page.getByRole('button', { name: 'Edit Sam Lee' }).click()
  const dialog = page.getByRole('dialog', { name: 'Edit Sam Lee' })
  await dialog.getByLabel('Organization').selectOption({ label: 'Bluegate Construction' })
  await dialog.getByRole('button', { name: 'Save' }).click()

  await expect(dialog.getByText('Sam Lee is the main contact on 2 deals. Change the main contact on those deals first.')).toBeVisible()
  await expect(dialog.getByLabel('Organization')).toHaveAttribute('aria-invalid', 'true')
  await expect(dialog).toBeVisible()

  await page.keyboard.press('Escape')
  await expect(page.getByRole('row', { name: /Sam Lee/ })).toContainText('Harbour Logistics')
})

test('DET-1 a contact is added from the organization page, with that organization already chosen', async ({ page }) => {
  await page.goto('/organizations')
  await page.getByRole('link', { name: 'Bluegate Construction' }).click()
  const contacts = page.getByRole('region', { name: 'Contacts' })
  await expect(contacts.getByText('2 contacts')).toBeVisible()

  await contacts.getByRole('button', { name: 'Add contact' }).click()
  const dialog = page.getByRole('dialog', { name: 'Add contact' })
  await expect(dialog.getByLabel('Organization').locator('option:checked')).toHaveText('Bluegate Construction')
  await dialog.getByLabel('Name').fill('Nia From Page')
  await dialog.getByRole('button', { name: 'Save' }).click()

  await expect(toast(page, 'Contact added.')).toBeVisible()
  await expect(contacts.getByText('3 contacts')).toBeVisible()
  await expect(contacts.getByRole('link', { name: 'Nia From Page' })).toBeVisible()
})

test('DET-2 the contact page shows the organization and the deals where they are the main contact', async ({ page }) => {
  await page.goto('/contacts')
  await page.getByRole('link', { name: 'Sam Lee' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Sam Lee' })).toBeVisible()
  await expect(page).toHaveTitle('Sam Lee · Accountable')

  const details = page.getByRole('region', { name: 'Details' })
  await expect(details.getByRole('link', { name: 'Harbour Logistics' })).toBeVisible()
  await expect(details.getByText('Customer')).toBeVisible()

  const deals = page.getByRole('region', { name: 'Deals' })
  await expect(deals.getByText('Main contact on 2 deals')).toBeVisible()
  await expect(deals.getByRole('link', { name: 'Fleet tracking' })).toBeVisible()
  await expect(deals.getByText('USD 48,000')).toBeVisible()
  await expect(deals.getByRole('link', { name: 'Office fit-out' })).toBeVisible()
  await expect(deals.getByText('USD 36,500')).toBeVisible()

  await details.getByRole('link', { name: 'Harbour Logistics' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Harbour Logistics' })).toBeVisible()
})

test('DET-4 deleting from the contact page returns to the table', async ({ page, request }) => {
  const organizations = await getJson<{ id: number; name: string }[]>(request, '/organizations')
  const created = await request.post('/api/contacts', { data: { name: 'Delete Me', organization_id: organizations[0].id } })
  expect(created.status()).toBe(201)

  await page.goto('/contacts')
  await page.getByRole('link', { name: 'Delete Me' }).click()
  await page.getByRole('button', { name: 'Delete', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Delete Delete Me?' })
  await expect(dialog).toContainText("This can't be undone.")
  await dialog.getByRole('button', { name: 'Delete' }).click()

  await expect(page).toHaveURL(/\/contacts$/)
  await expect(toast(page, 'Contact deleted.')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Delete Me' })).toHaveCount(0)
})

test('DET-4 editing from the contact page updates the page', async ({ page }) => {
  await page.goto('/contacts')
  await page.getByRole('link', { name: 'Priya Nair' }).click()
  await page.getByRole('button', { name: 'Edit', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Edit Priya Nair' })
  await dialog.getByLabel('Name').fill('Priya Nair-Shah')
  await dialog.getByRole('button', { name: 'Save' }).click()
  await expect(toast(page, 'Contact saved.')).toBeVisible()
  await expect(page.getByRole('heading', { level: 1, name: 'Priya Nair-Shah' })).toBeVisible()
  await expect(page).toHaveTitle('Priya Nair-Shah · Accountable')
})

test('QUA-6 a contact that does not exist shows a plain message with a way back', async ({ page, guard }) => {
  guard.allowConsole(/404/)
  await page.goto('/contacts/999999')
  await expect(page.getByRole('heading', { level: 1, name: 'Contact not found' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Go to the dashboard' })).toBeVisible()
})
