import type { Page } from '@playwright/test'
import { expect, test } from './fixtures'
import { getJson } from './helpers/api'
import { expectedOrganizationDelete, readDb, totalRows } from './helpers/db'

type Organization = { id: number; name: string }
type Contact = { id: number; name: string; organization_id: number }

const toast = (page: Page, message: string) => page.getByRole('region', { name: /Notifications/ }).getByText(message)

test('RUL-1 the organization dialog gives the counts from the data, and those records are gone afterwards', async ({ page, request }) => {
  const organizations = await getJson<Organization[]>(request, '/organizations')
  const harbour = organizations.find((organization) => organization.name === 'Harbour Logistics')!
  const detail = await getJson<{ contacts: { id: number }[]; deals: { id: number }[] }>(request, `/organizations/${harbour.id}`)

  // The numbers are worked out from the rows (the activities from the database file), not from the delete-impact endpoint.
  const expected = expectedOrganizationDelete(harbour.id)
  expect(expected.contacts).toBe(detail.contacts.length)
  expect(expected.deals).toBe(detail.deals.length)
  expect(expected).toMatchObject({ contacts: 3, deals: 2 })
  expect(expected.activities).toBeGreaterThan(0)
  const before = totalRows()

  await page.goto('/organizations')
  await page.getByRole('button', { name: 'Delete Harbour Logistics' }).click()
  const dialog = page.getByRole('dialog', { name: 'Delete Harbour Logistics?' })
  await expect(dialog).toContainText(
    `${expected.contacts} contacts, ${expected.deals} deals and ${expected.activities} activities will also be deleted. This can't be undone.`,
  )
  await dialog.getByRole('button', { name: 'Delete' }).click()
  await expect(toast(page, 'Organization deleted.')).toBeVisible()

  const after = totalRows()
  expect(before.organizations - after.organizations).toBe(1)
  expect(before.contacts - after.contacts).toBe(expected.contacts)
  expect(before.deals - after.deals).toBe(expected.deals)
  expect(before.activities - after.activities).toBe(expected.activities)
  readDb((query) => {
    expect(query('select id from contacts where organization_id = ?', harbour.id)).toEqual([])
    expect(query('select id from deals where organization_id = ?', harbour.id)).toEqual([])
    expect(query('select count(*) as n from activities where contact_id is not null and contact_id not in (select id from contacts)')[0]).toEqual({ n: 0 })
    expect(query('select count(*) as n from activities where deal_id is not null and deal_id not in (select id from deals)')[0]).toEqual({ n: 0 })
  })
})

test('RUL-3 the dialog for a main contact names the deals, and has no delete button', async ({ page, request }) => {
  const contacts = await getJson<Contact[]>(request, '/contacts')
  const sam = contacts.find((contact) => contact.name === 'Sam Lee')!
  const before = totalRows()

  await page.goto('/contacts')
  await page.getByRole('button', { name: 'Delete Sam Lee' }).click()
  const dialog = page.getByRole('dialog', { name: 'Delete Sam Lee?' })
  await expect(dialog).toContainText(
    'Sam Lee is the main contact on 2 deals: Fleet tracking, Office fit-out. Change the main contact on those deals first.',
  )
  await expect(dialog.getByRole('button', { name: 'Delete' })).toHaveCount(0)
  await dialog.getByRole('button', { name: 'Close' }).click()
  await expect(dialog).toBeHidden()

  expect((await request.get(`/api/contacts/${sam.id}`)).status()).toBe(200)
  expect(totalRows()).toEqual(before)
})

test('RUL-3 the same dialog opens from the contact page', async ({ page }) => {
  await page.goto('/contacts')
  await page.getByRole('link', { name: 'Sam Lee' }).click()
  await page.getByRole('button', { name: 'Delete', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Delete Sam Lee?' })
  await expect(dialog).toContainText('is the main contact on 2 deals: Fleet tracking, Office fit-out')
  await expect(dialog.getByRole('button', { name: 'Delete' })).toHaveCount(0)
})

test('RUL-3 a contact who is not a main contact is deleted with their activities, and the dialog counts them', async ({ page, request }) => {
  const contacts = await getJson<Contact[]>(request, '/contacts')
  // Priya Nair has activities and no deals, so she can go.
  const priya = contacts.find((contact) => contact.name === 'Priya Nair')!
  const expected = readDb((query) => ({
    deals: query<{ n: number }>('select count(*) as n from deals where contact_id = ?', priya.id)[0].n,
    activities: query<{ n: number }>('select count(*) as n from activities where contact_id = ?', priya.id)[0].n,
  }))
  expect(expected.deals).toBe(0)
  expect(expected.activities).toBeGreaterThan(0)
  const before = totalRows()

  await page.goto('/contacts')
  await page.getByRole('button', { name: 'Delete Priya Nair' }).click()
  const dialog = page.getByRole('dialog', { name: 'Delete Priya Nair?' })
  await expect(dialog).toContainText(`${expected.activities} ${expected.activities === 1 ? 'activity' : 'activities'} will also be deleted. This can't be undone.`)
  await dialog.getByRole('button', { name: 'Delete' }).click()
  await expect(toast(page, 'Contact deleted.')).toBeVisible()

  const after = totalRows()
  expect(before.contacts - after.contacts).toBe(1)
  expect(before.activities - after.activities).toBe(expected.activities)
  expect(before.deals).toBe(after.deals)
})

test('RUL-9 a main contact cannot be moved to another organization from the form', async ({ page, guard }) => {
  guard.allowConsole(/409/) // Chrome logs the refusal itself, and the refusal is what this test is about.
  await page.goto('/contacts')
  await page.getByRole('button', { name: 'Edit Sam Lee' }).click()
  const dialog = page.getByRole('dialog', { name: 'Edit Sam Lee' })
  await dialog.getByLabel('Organization').selectOption({ label: 'Atlas Precision Parts' })
  await dialog.getByRole('button', { name: 'Save' }).click()
  await expect(dialog.getByText('Sam Lee is the main contact on 2 deals. Change the main contact on those deals first.')).toBeVisible()
  readDb((query) => {
    const [row] = query<{ name: string }>('select o.name as name from contacts c join organizations o on o.id = c.organization_id where c.name = ?', 'Sam Lee')
    expect(row.name).toBe('Harbour Logistics')
  })
})
