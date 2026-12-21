import type { Page } from '@playwright/test'
import { expect, test } from './fixtures'
import { getJson } from './helpers/api'
import { readDb, totalRows } from './helpers/db'

type Deal = {
  id: number
  name: string
  organization_id: number
  organization_name: string
  contact_id: number
  contact_name: string
  stage: string
  value: number
  probability: number
  close_date: string | null
}
type Contact = { id: number; name: string; organization_id: number; status: string }
type Organization = { id: number; name: string }

const STAGE_ORDER = ['new', 'qualified', 'proposal', 'negotiation', 'won', 'lost']
const OPEN = new Set(['new', 'qualified', 'proposal', 'negotiation'])
const TODAY = '2026-06-15'

const toast = (page: Page, message: string) => page.getByRole('region', { name: /Notifications/ }).getByText(message)
const names = (page: Page) => page.locator('tbody tr td:first-child').allInnerTexts()
const count = (page: Page, text: string) => page.getByText(text, { exact: true })
const cells = (page: Page, column: number) => page.locator(`tbody tr td:nth-child(${column})`).allInnerTexts()
const isLate = (deal: Deal) => OPEN.has(deal.stage) && deal.close_date !== null && deal.close_date < TODAY
const dollars = (text: string) => Number(text.replace(/[^\d]/g, ''))

test('TBL-1 the table shows the count, a search box, an add button, and edit and delete on each row', async ({ page, request }) => {
  const deals = await getJson<Deal[]>(request, '/deals')
  await page.goto('/deals')
  await expect(page.getByRole('heading', { level: 1, name: 'Deals' })).toBeVisible()
  await expect(count(page, `${deals.length} deals`)).toBeVisible()
  await expect(page.getByRole('searchbox', { name: 'Search deals' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Add deal' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Edit Fleet tracking' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Delete Fleet tracking' })).toBeVisible()
  expect(await page.locator('tbody tr').count()).toBe(deals.length)
  for (const heading of ['Name', 'Organization', 'Main contact', 'Stage', 'Value', 'Probability', 'Close date']) {
    await expect(page.getByRole('columnheader', { name: heading })).toBeVisible()
  }
})

test('TBL-3 the table starts with the soonest close date first, and deals without a date last', async ({ page, request }) => {
  const deals = await getJson<Deal[]>(request, '/deals')
  await page.goto('/deals')
  await expect(page.getByRole('columnheader', { name: 'Close date' })).toHaveAttribute('aria-sort', 'ascending')

  const dated = deals.filter((deal) => deal.close_date).sort((a, b) => a.close_date!.localeCompare(b.close_date!))
  const undated = deals.filter((deal) => !deal.close_date)
  const shown = await cells(page, 7)
  expect(shown.slice(0, dated.length).every((text) => /\d{1,2} \w{3} \d{4}/.test(text))).toBe(true)
  expect(shown.slice(dated.length).every((text) => text.trim() === '–')).toBe(true)
  expect(shown).toHaveLength(dated.length + undated.length)

  // Clicking again reverses it, and the empty ones stay last.
  await page.getByRole('button', { name: 'Close date' }).click()
  await expect(page.getByRole('columnheader', { name: 'Close date' })).toHaveAttribute('aria-sort', 'descending')
  const reversed = await cells(page, 7)
  expect(reversed.slice(reversed.length - undated.length).every((text) => text.trim() === '–')).toBe(true)
})

test('TBL-2 a search finds a deal by a word from its organization or from its main contact, and needs every word', async ({ page, request }) => {
  const deals = await getJson<Deal[]>(request, '/deals')
  const fleet = deals.find((deal) => deal.name === 'Fleet tracking')!
  const orgWord = fleet.organization_name.split(' ')[0].toLowerCase()
  const contactWord = fleet.contact_name.split(' ')[1].toLowerCase()
  const byOrganization = deals.filter((deal) => deal.organization_name.toLowerCase().includes(orgWord))
  const byContact = deals.filter((deal) => deal.contact_name.toLowerCase().includes(contactWord))
  expect(byOrganization.length).toBeGreaterThan(0)
  expect(byContact.length).toBeGreaterThan(0)

  await page.goto('/deals')
  const search = page.getByRole('searchbox', { name: 'Search deals' })
  await search.fill(orgWord.toUpperCase())
  await expect(count(page, `Showing ${byOrganization.length} of ${deals.length}`)).toBeVisible()
  await expect.poll(() => names(page)).toEqual(expect.arrayContaining(byOrganization.map((deal) => deal.name)))

  await search.fill(contactWord)
  await expect(count(page, `Showing ${byContact.length} of ${deals.length}`)).toBeVisible()

  await search.fill(`${orgWord} ${contactWord}`)
  const both = deals.filter((deal) => byOrganization.includes(deal) && byContact.includes(deal))
  await expect.poll(() => names(page)).toEqual(expect.arrayContaining(both.map((deal) => deal.name)))
  expect((await names(page)).length).toBe(both.length)

  await search.fill('zzzz')
  await expect(page.getByText('Nothing matches "zzzz".')).toBeVisible()
})

test('TBL-3 value sorts by number, and stage in pipeline order', async ({ page, request }) => {
  const deals = await getJson<Deal[]>(request, '/deals')
  await page.goto('/deals')

  await page.getByRole('button', { name: 'Value' }).click()
  await expect
    .poll(async () => (await cells(page, 5)).map(dollars))
    .toEqual(deals.map((deal) => deal.value).sort((a, b) => a - b))
  await page.getByRole('button', { name: 'Value' }).click()
  await expect
    .poll(async () => (await cells(page, 5)).map(dollars))
    .toEqual(deals.map((deal) => deal.value).sort((a, b) => b - a))

  await page.getByRole('button', { name: 'Stage' }).click()
  const stages = async () => (await cells(page, 4)).map((text) => text.trim().toLowerCase())
  await expect.poll(stages).toEqual(deals.map((deal) => deal.stage).sort((a, b) => STAGE_ORDER.indexOf(a) - STAGE_ORDER.indexOf(b)))
})

test('TBL-8 and RUL-8 the Late chip shows on exactly the open deals past their close date', async ({ page, request }) => {
  const deals = await getJson<Deal[]>(request, '/deals')
  const late = deals.filter(isLate)
  expect(late.length, 'The sample data has late deals (SEED-7)').toBeGreaterThan(0)
  expect(deals.some((deal) => !OPEN.has(deal.stage) && deal.close_date && deal.close_date < TODAY), 'and a closed deal with a past date').toBe(true)

  await page.goto('/deals')
  await expect(page.locator('tbody').getByText('Late', { exact: true })).toHaveCount(late.length)
  for (const deal of late) {
    await expect(page.getByRole('row', { name: new RegExp(deal.name) }).getByText('Late', { exact: true })).toBeVisible()
  }
  const closedWithPastDate = deals.find((deal) => !OPEN.has(deal.stage) && deal.close_date && deal.close_date < TODAY)!
  await expect(page.getByRole('row', { name: new RegExp(closedWithPastDate.name) }).getByText('Late', { exact: true })).toHaveCount(0)
})

test('TBL-9 and RUN-3 adding a deal shows a toast and a row, and survives a reload', async ({ page, request }) => {
  const before = (await getJson<Deal[]>(request, '/deals')).length
  await page.goto('/deals')
  await page.getByRole('button', { name: 'Add deal' }).click()
  const dialog = page.getByRole('dialog', { name: 'Add deal' })
  await expect(dialog.getByLabel('Stage')).toHaveValue('new')
  await expect(dialog.getByLabel('Probability')).toHaveValue('5')
  await expect(dialog.getByLabel('Main contact')).toBeDisabled()

  await dialog.getByRole('button', { name: 'Save' }).click()
  await expect(dialog.getByText('Enter a name.')).toBeVisible()
  await expect(dialog.getByText('Choose an organization.')).toBeVisible()
  await expect(dialog.getByText('Enter a value of 0 or more.')).toBeVisible()

  await dialog.getByLabel('Name').fill('Depot lighting')
  await dialog.getByLabel('Organization').selectOption({ label: 'Bluegate Construction' })
  await expect(dialog.getByLabel('Main contact')).toBeEnabled()
  await dialog.getByRole('button', { name: 'Save' }).click()
  await expect(dialog.getByText('Choose a main contact.')).toBeVisible()
  await dialog.getByLabel('Main contact').selectOption({ index: 1 })
  await dialog.getByLabel('Value (USD)').fill('12500')
  await dialog.getByLabel('Close date').fill('2026-09-30')
  await dialog.getByRole('button', { name: 'Save' }).click()

  await expect(toast(page, 'Deal added.')).toBeVisible()
  await expect(dialog).toBeHidden()
  const row = page.getByRole('row', { name: /Depot lighting/ })
  await expect(row).toContainText('Bluegate Construction')
  await expect(row).toContainText('New')
  await expect(row).toContainText('USD 12,500')
  await expect(row).toContainText('5%')
  await expect(row).toContainText('30 Sep 2026')
  await expect(count(page, `${before + 1} deals`)).toBeVisible()

  await page.reload()
  await expect(page.getByRole('row', { name: /Depot lighting/ })).toContainText('USD 12,500')
  await expect(count(page, `${before + 1} deals`)).toBeVisible()
})

test('RUL-6 and call 8 in the edit form, changing the stage fills the probability and, at Won, today; saving makes the customer', async ({
  page,
  request,
}) => {
  const contacts = await getJson<Contact[]>(request, '/contacts')
  const organizations = await getJson<Organization[]>(request, '/organizations')
  const lead = contacts.find((contact) => contact.status === 'lead')!
  const organization = organizations.find((item) => item.id === lead.organization_id)!
  const created = await request.post('/api/deals', {
    data: { name: 'Edit stage deal', organization_id: organization.id, contact_id: lead.id, value: 20000, stage: 'proposal', close_date: '2026-09-01' },
  })
  expect(created.status()).toBe(201)

  await page.goto('/deals')
  await page.getByRole('button', { name: 'Edit Edit stage deal' }).click()
  const dialog = page.getByRole('dialog', { name: 'Edit Edit stage deal' })
  await expect(dialog.getByLabel('Probability')).toHaveValue('40')

  await dialog.getByLabel('Stage').selectOption('negotiation')
  await expect(dialog.getByLabel('Probability')).toHaveValue('70')
  await expect(dialog.getByLabel('Close date')).toHaveValue('2026-09-01')

  await dialog.getByLabel('Stage').selectOption('won')
  await expect(dialog.getByLabel('Probability')).toHaveValue('100')
  await expect(dialog.getByLabel('Close date')).toHaveValue(TODAY)

  await dialog.getByRole('button', { name: 'Save' }).click()
  await expect(toast(page, 'Deal saved.')).toBeVisible()
  const row = page.getByRole('row', { name: /Edit stage deal/ })
  await expect(row).toContainText('Won')
  await expect(row).toContainText('100%')
  await expect(row).toContainText('15 Jun 2026')

  // The contact became a customer, with one entry saying so (RUL-6).
  const saved = await getJson<Contact>(request, `/contacts/${lead.id}`)
  expect(saved.status).toBe('customer')
  readDb((query) => {
    const entries = query<{ description: string }>(
      "select description from activities where contact_id = ? and kind = 'became_customer'",
      lead.id,
    )
    expect(entries).toEqual([{ description: 'Became a customer when Edit stage deal was won' }])
  })
})

test('RUL-9 changing the organization clears the contact and needs one from the new organization', async ({ page, request }) => {
  const deals = await getJson<Deal[]>(request, '/deals')
  const deal = deals.find((item) => item.name === 'Office fit-out')!
  await page.goto('/deals')
  await page.getByRole('button', { name: 'Edit Office fit-out' }).click()
  const dialog = page.getByRole('dialog', { name: 'Edit Office fit-out' })
  await expect(dialog.getByLabel('Main contact').locator('option:checked')).toHaveText(deal.contact_name)

  await dialog.getByLabel('Organization').selectOption({ label: 'Bluegate Construction' })
  await expect(dialog.getByLabel('Main contact')).toHaveValue('')
  await dialog.getByRole('button', { name: 'Save' }).click()
  await expect(dialog.getByText('Choose a main contact.')).toBeVisible()

  await dialog.getByLabel('Main contact').selectOption({ index: 1 })
  await dialog.getByRole('button', { name: 'Save' }).click()
  await expect(toast(page, 'Deal saved.')).toBeVisible()
  await expect(page.getByRole('row', { name: /Office fit-out/ })).toContainText('Bluegate Construction')
})

test('RUL-9 an organization with no contacts says so, with a link to add one', async ({ page, request }) => {
  const created = await request.post('/api/organizations', { data: { name: 'Contactless Co' } })
  const organization = (await created.json()) as Organization
  await page.goto('/deals')
  await page.getByRole('button', { name: 'Add deal' }).click()
  const dialog = page.getByRole('dialog', { name: 'Add deal' })
  await dialog.getByLabel('Organization').selectOption({ label: 'Contactless Co' })
  await expect(dialog.getByText('This organization has no contacts yet.')).toBeVisible()
  const link = dialog.getByRole('link', { name: 'Add a contact first.' })
  await expect(link).toHaveAttribute('href', `/organizations/${organization.id}`)
  await link.click()
  await expect(page.getByRole('heading', { level: 1, name: 'Contactless Co' })).toBeVisible()
})

test('TBL-9 a refusal from the server shows next to its field', async ({ page, request, guard }) => {
  guard.allowConsole(/422/)
  // The form checks the same rules, so a request that gets past it needs a record that changed underneath it.
  const deals = await getJson<Deal[]>(request, '/deals')
  const contacts = await getJson<Contact[]>(request, '/contacts')
  const deal = deals.find((item) => item.name === 'Office fit-out')!
  const fleet = deals.find((item) => item.name === 'Fleet tracking')!
  const priya = contacts.find((contact) => contact.name === 'Priya Nair')!
  await page.goto('/deals')
  await page.getByRole('button', { name: 'Edit Office fit-out' }).click()
  const dialog = page.getByRole('dialog', { name: 'Edit Office fit-out' })
  await expect(dialog.getByLabel('Main contact').locator('option:checked')).toHaveText(deal.contact_name)

  // Meanwhile the main contact is replaced on both deals and deleted, so the form still holds a contact who is gone.
  for (const id of [deal.id, fleet.id]) {
    expect((await request.patch(`/api/deals/${id}`, { data: { contact_id: priya.id } })).status()).toBe(200)
  }
  expect((await request.delete(`/api/contacts/${deal.contact_id}`)).status()).toBe(204)

  await dialog.getByRole('button', { name: 'Save' }).click()
  await expect(dialog.getByText('Choose a contact who works at this organization.')).toBeVisible()
  await expect(dialog.getByLabel('Main contact')).toHaveAttribute('aria-invalid', 'true')
  await expect(dialog).toBeVisible()
})

test('RUL-2 the delete dialog counts the deal’s activities, and they are gone afterwards', async ({ page, request }) => {
  const deals = await getJson<Deal[]>(request, '/deals')
  const deal = deals.find((item) => item.name === 'Fleet tracking')!
  const expected = readDb((query) => query<{ n: number }>('select count(*) as n from activities where deal_id = ?', deal.id)[0].n)
  expect(expected).toBeGreaterThan(0)
  const before = totalRows()

  await page.goto('/deals')
  await page.getByRole('button', { name: 'Delete Fleet tracking' }).click()
  const dialog = page.getByRole('dialog', { name: 'Delete Fleet tracking?' })
  await expect(dialog).toContainText(`${expected} ${expected === 1 ? 'activity' : 'activities'} will also be deleted. This can't be undone.`)
  await dialog.getByRole('button', { name: 'Delete' }).click()

  await expect(toast(page, 'Deal deleted.')).toBeVisible()
  await expect(page.getByRole('row', { name: /Fleet tracking/ })).toHaveCount(0)
  const after = totalRows()
  expect(before.deals - after.deals).toBe(1)
  expect(before.activities - after.activities).toBe(expected)
  expect(before.contacts).toBe(after.contacts)
  readDb((query) => expect(query('select id from activities where deal_id = ?', deal.id)).toEqual([]))
})

test('RUL-3 changing the main contact on the deals lets the contact be deleted', async ({ page, request }) => {
  const contacts = await getJson<Contact[]>(request, '/contacts')
  const sam = contacts.find((contact) => contact.name === 'Sam Lee')!
  const priya = contacts.find((contact) => contact.name === 'Priya Nair')!

  for (const name of ['Fleet tracking', 'Office fit-out']) {
    await page.goto('/deals')
    await page.getByRole('button', { name: `Edit ${name}` }).click()
    const dialog = page.getByRole('dialog', { name: `Edit ${name}` })
    await dialog.getByLabel('Main contact').selectOption({ label: 'Priya Nair' })
    await dialog.getByRole('button', { name: 'Save' }).click()
    await expect(toast(page, 'Deal saved.')).toBeVisible()
    await expect(dialog).toBeHidden()
  }
  readDb((query) => expect(query('select id from deals where contact_id = ?', sam.id)).toEqual([]))

  await page.goto('/contacts')
  await page.getByRole('button', { name: 'Delete Sam Lee' }).click()
  const dialog = page.getByRole('dialog', { name: 'Delete Sam Lee?' })
  await expect(dialog.getByRole('button', { name: 'Delete' })).toBeVisible()
  await dialog.getByRole('button', { name: 'Delete' }).click()
  await expect(toast(page, 'Contact deleted.')).toBeVisible()
  expect((await request.get(`/api/contacts/${sam.id}`)).status()).toBe(404)
  expect(readDb((query) => query<{ n: number }>('select count(*) as n from deals where contact_id = ?', priya.id)[0].n)).toBeGreaterThanOrEqual(2)
})

test('DET-1 a deal is added from the organization page, with that organization already chosen', async ({ page }) => {
  await page.goto('/organizations')
  await page.getByRole('link', { name: 'Bluegate Construction' }).click()
  const deals = page.getByRole('region', { name: 'Deals' })
  const before = Number((await deals.getByText(/^\d+ deals?$/).innerText()).split(' ')[0])

  await deals.getByRole('button', { name: 'Add deal' }).click()
  const dialog = page.getByRole('dialog', { name: 'Add deal' })
  await expect(dialog.getByLabel('Organization').locator('option:checked')).toHaveText('Bluegate Construction')
  await expect(dialog.getByLabel('Main contact')).toBeEnabled()
  await dialog.getByLabel('Name').fill('Deal from the page')
  await dialog.getByLabel('Main contact').selectOption({ index: 1 })
  await dialog.getByLabel('Value (USD)').fill('9000')
  await dialog.getByRole('button', { name: 'Save' }).click()

  await expect(toast(page, 'Deal added.')).toBeVisible()
  await expect(deals.getByRole('link', { name: 'Deal from the page' })).toBeVisible()
  await expect(deals.getByText(`${before + 1} deals`)).toBeVisible()
})

test('DET-3 the deal page shows the organization, main contact, stage, value, probability and close date', async ({ page, request }) => {
  const deals = await getJson<Deal[]>(request, '/deals')
  const deal = deals.find((item) => item.name === 'Office fit-out')!
  await page.goto('/deals')
  await page.getByRole('link', { name: 'Office fit-out' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Office fit-out' })).toBeVisible()
  await expect(page).toHaveTitle('Office fit-out · Accountable')

  const details = page.getByRole('region', { name: 'Details' })
  await expect(details.getByRole('link', { name: deal.organization_name })).toBeVisible()
  await expect(details.getByRole('link', { name: deal.contact_name })).toBeVisible()
  await expect(details.getByText('Proposal')).toBeVisible()
  await expect(details.getByText('USD 36,500')).toBeVisible()
  await expect(details.getByText(`${deal.probability}%`)).toBeVisible()
  if (deal.close_date) await expect(details.getByText(/\d{1,2} \w{3} \d{4}/).first()).toBeVisible()

  await details.getByRole('link', { name: deal.contact_name }).click()
  await expect(page.getByRole('heading', { level: 1, name: deal.contact_name })).toBeVisible()
})

test('RUL-8 and DSH-2 the Late chips on the Deals page add up to the late count on the dashboard', async ({ page }) => {
  await page.goto('/deals')
  await expect(page.getByRole('heading', { name: 'Deals', level: 1 })).toBeVisible()
  const chips = await page.locator('tbody').getByText('Late', { exact: true }).count()
  expect(chips).toBeGreaterThan(0)

  await page.getByRole('navigation').getByRole('link', { name: 'Dashboard' }).click()
  await expect(page.getByRole('region', { name: 'Needs attention', exact: true })).toContainText(new RegExp(`${chips}\\s*late deals?`))
})

test('DET-3 a late deal shows the Late chip on its page', async ({ page, request }) => {
  const deals = await getJson<Deal[]>(request, '/deals')
  const late = deals.find(isLate)!
  await page.goto(`/deals/${late.id}`)
  await expect(page.getByRole('heading', { level: 1, name: late.name })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Details' }).getByText('Late', { exact: true })).toBeVisible()
})

test('DET-4 deleting from the deal page returns to the table', async ({ page, request }) => {
  const deals = await getJson<Deal[]>(request, '/deals')
  const deal = deals.find((item) => item.name === 'Office fit-out')!
  await page.goto(`/deals/${deal.id}`)
  await page.getByRole('button', { name: 'Delete', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Delete Office fit-out?' })
  await dialog.getByRole('button', { name: 'Delete' }).click()

  await expect(page).toHaveURL(/\/deals$/)
  await expect(toast(page, 'Deal deleted.')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Office fit-out' })).toHaveCount(0)
})

test('DET-4 editing from the deal page updates the page', async ({ page, request }) => {
  const deals = await getJson<Deal[]>(request, '/deals')
  const deal = deals.find((item) => item.name === 'Office fit-out')!
  await page.goto(`/deals/${deal.id}`)
  await page.getByRole('button', { name: 'Edit', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Edit Office fit-out' })
  await dialog.getByLabel('Name').fill('Office fit-out, phase 2')
  await dialog.getByLabel('Value (USD)').fill('40000')
  await dialog.getByRole('button', { name: 'Save' }).click()
  await expect(toast(page, 'Deal saved.')).toBeVisible()
  await expect(page.getByRole('heading', { level: 1, name: 'Office fit-out, phase 2' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Details' }).getByText('USD 40,000')).toBeVisible()
})

test('QUA-6 a deal that does not exist shows a plain message with a way back', async ({ page, guard }) => {
  guard.allowConsole(/404/)
  await page.goto('/deals/999999')
  await expect(page.getByRole('heading', { level: 1, name: 'Deal not found' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Go to the dashboard' })).toBeVisible()
})
