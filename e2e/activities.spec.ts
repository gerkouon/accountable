import type { Locator, Page } from '@playwright/test'
import { expect, test } from './fixtures'
import { getJson } from './helpers/api'
import { totalRows } from './helpers/db'

type Entry = {
  id: number
  kind: string
  description: string
  occurred_at: string
  follow_up_date: string | null
  follow_up_done: boolean
  deal_id: number | null
  deal_name: string | null
  editable: boolean
}
type Contact = { id: number; name: string; organization_id: number; status: string }
type Deal = { id: number; name: string; contact_id: number }

const TODAY_LABEL = '15 Jun 2026'

const toast = (page: Page, message: string) => page.getByRole('region', { name: /Notifications/ }).getByText(message)
const timeline = (page: Page) => page.getByRole('region', { name: 'Timeline' })
const entries = (page: Page) => timeline(page).getByRole('list', { name: 'Timeline entries' }).getByRole('listitem')
const timelineOf = (request: Parameters<typeof getJson>[0], about: 'contacts' | 'deals', id: number) =>
  getJson<Entry[]>(request, `/${about}/${id}/timeline`)

async function contactNamed(request: Parameters<typeof getJson>[0], name: string) {
  const contacts = await getJson<Contact[]>(request, '/contacts')
  return contacts.find((contact) => contact.name === name)!
}

async function logCall(page: Page, description: string, followUp?: string) {
  await timeline(page).getByRole('button', { name: 'Log activity' }).click()
  const dialog = page.getByRole('dialog', { name: 'Log activity' })
  await dialog.getByLabel('Type').selectOption('call')
  await dialog.getByLabel('Description').fill(description)
  if (followUp) await dialog.getByLabel('Follow-up date').fill(followUp)
  await dialog.getByRole('button', { name: 'Save' }).click()
  await expect(toast(page, 'Activity logged.')).toBeVisible()
  await expect(dialog).toBeHidden()
}

test('DET-5 and DET-6 a call with a follow-up logged on a contact shows first in the timeline, and stays after a reload', async ({ page, request }) => {
  const priya = await contactNamed(request, 'Priya Nair')
  const before = await timelineOf(request, 'contacts', priya.id)
  await page.goto(`/contacts/${priya.id}`)
  await expect(entries(page)).toHaveCount(before.length)

  await timeline(page).getByRole('button', { name: 'Log activity' }).click()
  const dialog = page.getByRole('dialog', { name: 'Log activity' })
  // "When" starts as the server's now, which is a fixed date in the test run.
  await expect(dialog.getByLabel('When')).toHaveValue(/^2026-06-15T\d\d:\d\d$/)
  await expect(dialog.getByLabel('Type')).toHaveValue('note')
  await dialog.getByLabel('Type').selectOption('call')
  await dialog.getByLabel('Description').fill('Agreed the renewal terms by phone')
  await dialog.getByLabel('Follow-up date').fill('2026-06-22')
  await dialog.getByRole('button', { name: 'Save' }).click()

  await expect(toast(page, 'Activity logged.')).toBeVisible()
  await expect(dialog).toBeHidden()
  await expect(entries(page)).toHaveCount(before.length + 1)
  const first = entries(page).first()
  await expect(first).toContainText('Agreed the renewal terms by phone')
  await expect(first).toContainText('Call')
  await expect(first).toContainText(TODAY_LABEL)
  await expect(first).toContainText('22 Jun 2026')
  await expect(first).toContainText('Mon 22 Jun')

  await page.reload()
  await expect(entries(page).first()).toContainText('Agreed the renewal terms by phone')
  const after = await timelineOf(request, 'contacts', priya.id)
  expect(after[0]).toMatchObject({ description: 'Agreed the renewal terms by phone', kind: 'call', follow_up_date: '2026-06-22', follow_up_done: false })
})

test('DET-8 the Done checkbox marks a follow-up done, and it can be undone', async ({ page, request }) => {
  const priya = await contactNamed(request, 'Priya Nair')
  await page.goto(`/contacts/${priya.id}`)
  await logCall(page, 'Call back about the contract', '2026-06-10')

  const first = entries(page).first()
  await expect(first).toContainText('5 days overdue')
  const box = first.getByRole('checkbox', { name: `Mark done: follow-up on call of ${TODAY_LABEL}` })
  await expect(box).not.toBeChecked()
  await box.check()
  await expect(first.getByRole('checkbox', { name: /Mark not done/ })).toBeChecked()
  await expect(first).not.toContainText('5 days overdue')
  await expect(first).toContainText('Done')
  await expect.poll(async () => (await timelineOf(request, 'contacts', priya.id))[0].follow_up_done).toBe(true)

  await page.reload()
  await expect(entries(page).first().getByRole('checkbox', { name: /Mark not done/ })).toBeChecked()
  await entries(page).first().getByRole('checkbox', { name: /Mark not done/ }).uncheck()
  await expect(entries(page).first()).toContainText('5 days overdue')
  await expect.poll(async () => (await timelineOf(request, 'contacts', priya.id))[0].follow_up_done).toBe(false)
})

test('DET-5 an activity logged on a deal shows on the deal, and on its main contact with the deal named', async ({ page, request }) => {
  const sam = await contactNamed(request, 'Sam Lee')
  const deals = await getJson<Deal[]>(request, '/deals')
  const deal = deals.find((item) => item.name === 'Office fit-out')!
  expect(deal.contact_id).toBe(sam.id)

  await page.goto(`/deals/${deal.id}`)
  await logCall(page, 'Walked the site with the facilities team')
  await expect(entries(page).first()).toContainText('Walked the site with the facilities team')
  // On the deal's own page the deal isn't named again.
  await expect(entries(page).first().getByRole('link')).toHaveCount(0)

  await page.goto(`/contacts/${sam.id}`)
  const first = entries(page).first()
  await expect(first).toContainText('Walked the site with the facilities team')
  await first.getByRole('link', { name: 'Office fit-out' }).click()
  await expect(page).toHaveURL(new RegExp(`/deals/${deal.id}$`))
  await expect(page.getByRole('heading', { level: 1, name: 'Office fit-out' })).toBeVisible()
})

test('RUL-5 and DET-6 a contact’s timeline names the deals its entries came from, and links to them', async ({ page, request }) => {
  const sam = await contactNamed(request, 'Sam Lee')
  const expected = await timelineOf(request, 'contacts', sam.id)
  await page.goto(`/contacts/${sam.id}`)
  await expect(entries(page)).toHaveCount(expected.length)
  expect(expected.some((entry) => entry.deal_name === 'Fleet tracking')).toBe(true)

  const fromDeals = expected.filter((entry) => entry.deal_name)
  await expect(timeline(page).getByRole('link', { name: 'Fleet tracking' })).toHaveCount(fromDeals.filter((entry) => entry.deal_name === 'Fleet tracking').length)
  // Newest first: the descriptions appear in the order the API gives them.
  const shown = await entries(page).evaluateAll((items) => items.map((item) => item.querySelector('p.break-words')?.textContent ?? ''))
  expect(shown).toEqual(expected.map((entry) => entry.description))
})

test('DET-7 an activity can be edited, and the time is kept when it is not touched', async ({ page, request }) => {
  const priya = await contactNamed(request, 'Priya Nair')
  const all = await timelineOf(request, 'contacts', priya.id)
  const before = all.find((entry) => entry.editable)!
  await page.goto(`/contacts/${priya.id}`)
  // The sample data repeats some texts, so the entry is picked by its place in the list.
  const row = entries(page).nth(all.indexOf(before))
  await expect(row).toContainText(before.description)
  await row.getByRole('button', { name: /^Edit / }).click()
  const dialog = page.getByRole('dialog', { name: 'Edit activity' })
  await expect(dialog.getByLabel('Description')).toHaveValue(before.description)

  await dialog.getByLabel('Type').selectOption('note')
  await dialog.getByLabel('Description').fill('Changed the wording of this entry')
  await dialog.getByLabel('Follow-up date').fill('2026-07-01')
  await dialog.getByRole('button', { name: 'Save' }).click()
  await expect(toast(page, 'Activity saved.')).toBeVisible()
  await expect(entries(page).nth(all.indexOf(before))).toContainText('Changed the wording of this entry')
  await expect(entries(page).nth(all.indexOf(before))).toContainText('Note')

  await page.reload()
  const after = (await timelineOf(request, 'contacts', priya.id)).find((entry) => entry.id === before.id)!
  expect(after).toMatchObject({ description: 'Changed the wording of this entry', kind: 'note', follow_up_date: '2026-07-01' })
  expect(after.occurred_at).toBe(before.occurred_at)
})

test('RUL-4 and DET-7 deleting an activity asks first, and removes only that activity', async ({ page, request }) => {
  const priya = await contactNamed(request, 'Priya Nair')
  const all = await timelineOf(request, 'contacts', priya.id)
  const target = all.find((entry) => entry.editable)!
  const before = totalRows()
  await page.goto(`/contacts/${priya.id}`)

  const row = () => entries(page).nth(all.indexOf(target))
  await expect(row()).toContainText(target.description)
  await row().getByRole('button', { name: /^Delete / }).click()
  const dialog = page.getByRole('dialog', { name: 'Delete this activity?' })
  await expect(dialog).toContainText("This can't be undone.")
  await dialog.getByRole('button', { name: 'Cancel' }).click()
  await expect(dialog).toBeHidden()
  expect(totalRows()).toEqual(before)

  await row().getByRole('button', { name: /^Delete / }).click()
  await dialog.getByRole('button', { name: 'Delete' }).click()
  await expect(toast(page, 'Activity deleted.')).toBeVisible()
  await expect(entries(page)).toHaveCount(all.length - 1)

  const after = totalRows()
  expect(before.activities - after.activities).toBe(1)
  expect({ ...after, activities: 0 }).toEqual({ ...before, activities: 0 })
  expect((await timelineOf(request, 'contacts', priya.id)).map((entry) => entry.id)).toEqual(all.filter((entry) => entry.id !== target.id).map((entry) => entry.id))
})

test('DET-7 the entries the app wrote show no edit and no delete', async ({ page, request }) => {
  const sam = await contactNamed(request, 'Sam Lee')
  await page.goto(`/contacts/${sam.id}`)
  await expect(entries(page).first()).toBeVisible()
  const moves = timeline(page).locator('li[data-kind="stage_move"]')
  const customers = timeline(page).locator('li[data-kind="became_customer"]')
  expect(await moves.count()).toBeGreaterThan(0)
  await expect(customers).toHaveCount(1)
  await expect(customers).toContainText('Became a customer when')
  for (const group of [moves, customers]) {
    for (let index = 0; index < (await group.count()); index++) {
      await expect(group.nth(index).getByRole('button')).toHaveCount(0)
    }
  }
  // The logged ones next to them do.
  await expect(timeline(page).locator('li[data-kind="call"], li[data-kind="email"], li[data-kind="note"]').first().getByRole('button', { name: /^Edit / })).toBeVisible()
})

test('RUL-5 and RUL-6 moving a deal to Won in its edit form shows on the deal, on its contact with the deal named, and makes the customer', async ({
  page,
  request,
}) => {
  const contacts = await getJson<Contact[]>(request, '/contacts')
  const lead = contacts.find((contact) => contact.status === 'lead')!
  const created = await request.post('/api/deals', {
    data: { name: 'Timeline deal', organization_id: lead.organization_id, contact_id: lead.id, value: 20000, stage: 'proposal', close_date: '2026-09-01' },
  })
  expect(created.status()).toBe(201)
  const deal = (await created.json()) as Deal

  await page.goto(`/deals/${deal.id}`)
  await expect(page.getByText('Nothing logged yet.')).toBeVisible()
  await page.getByRole('button', { name: 'Edit', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Edit Timeline deal' })
  await dialog.getByLabel('Stage').selectOption('won')
  await dialog.getByRole('button', { name: 'Save' }).click()
  await expect(toast(page, 'Deal saved.')).toBeVisible()

  // On the deal.
  await expect(entries(page)).toHaveCount(1)
  await expect(entries(page).first()).toContainText('Moved from Proposal to Won')
  await expect(entries(page).first()).toContainText('Stage change')

  // On the contact: the stage move with the deal named, and the customer entry.
  await page.goto(`/contacts/${lead.id}`)
  await expect(page.getByRole('region', { name: 'Details' }).getByText('Customer')).toBeVisible()
  const move = entries(page).filter({ hasText: 'Moved from Proposal to Won' })
  await expect(move.getByRole('link', { name: 'Timeline deal' })).toHaveAttribute('href', `/deals/${deal.id}`)
  await expect(entries(page).filter({ hasText: 'Became a customer when Timeline deal was won' })).toHaveCount(1)
})

test('QUA-6 a contact with nothing logged shows the empty message', async ({ page, request }) => {
  const marcus = await contactNamed(request, 'Marcus Boyd')
  expect(await timelineOf(request, 'contacts', marcus.id)).toEqual([])
  await page.goto(`/contacts/${marcus.id}`)
  await expect(timeline(page).getByText('Nothing logged yet.')).toBeVisible()
  await expect(timeline(page).getByText('Log a note, call or email.')).toBeVisible()
  await expect(timeline(page).getByRole('button', { name: 'Log activity' })).toBeVisible()
})

test('DET-5 a time in the future is refused in the form, and nothing is saved', async ({ page, request }) => {
  const marcus = await contactNamed(request, 'Marcus Boyd')
  await page.goto(`/contacts/${marcus.id}`)
  await timeline(page).getByRole('button', { name: 'Log activity' }).click()
  const dialog = page.getByRole('dialog', { name: 'Log activity' })
  await dialog.getByLabel('Description').fill('Will call next week')
  await dialog.getByLabel('When').fill('2026-06-16T09:00')
  await dialog.getByRole('button', { name: 'Save' }).click()
  await expect(dialog.getByText("Choose a time that isn't in the future.")).toBeVisible()
  await expect(dialog.getByLabel('When')).toHaveAttribute('aria-invalid', 'true')
  expect(await timelineOf(request, 'contacts', marcus.id)).toEqual([])

  // A time earlier today is fine.
  await dialog.getByLabel('When').fill('2026-06-15T00:01')
  await dialog.getByRole('button', { name: 'Save' }).click()
  await expect(toast(page, 'Activity logged.')).toBeVisible()
  await expect(entries(page)).toHaveCount(1)
  await expect(entries(page).first()).toContainText('15 Jun 2026, 00:01')
})

test('DET-5 the description is required', async ({ page, request }) => {
  const marcus = await contactNamed(request, 'Marcus Boyd')
  await page.goto(`/contacts/${marcus.id}`)
  await timeline(page).getByRole('button', { name: 'Log activity' }).click()
  const dialog = page.getByRole('dialog', { name: 'Log activity' })
  await dialog.getByRole('button', { name: 'Save' }).click()
  await expect(dialog.getByText('Enter a description.')).toBeVisible()
  await expect(dialog).toBeVisible()
  const field: Locator = dialog.getByLabel('Description')
  await expect(field).toHaveAttribute('aria-invalid', 'true')
})

test('DET-8 a follow-up logged on a contact shows on the dashboard list, and Done there takes it off', async ({ page, request }) => {
  const priya = await contactNamed(request, 'Priya Nair')
  await page.goto(`/contacts/${priya.id}`)
  await logCall(page, 'Confirm the renewal date by phone', '2026-06-16')

  await page.getByRole('navigation').getByRole('link', { name: 'Dashboard' }).click()
  const list = page.getByRole('list', { name: 'Follow-ups' })
  const item = list.getByRole('listitem').filter({ hasText: 'Confirm the renewal date by phone' })
  await expect(item).toContainText('Tomorrow')
  await expect(item).toContainText('Priya Nair')
  await expect(item.getByRole('link', { name: 'Priya Nair' })).toHaveAttribute('href', `/contacts/${priya.id}`)

  await item.getByRole('checkbox', { name: /Mark done/ }).check()
  await expect(list.getByRole('listitem').filter({ hasText: 'Confirm the renewal date by phone' })).toHaveCount(0)
  await expect.poll(async () => (await timelineOf(request, 'contacts', priya.id))[0].follow_up_done).toBe(true)

  // The timeline shows it done, and a reload of the dashboard doesn't bring it back.
  await page.reload()
  await expect(page.getByRole('list', { name: 'Follow-ups' }).getByText('Confirm the renewal date by phone')).toHaveCount(0)
})

test('DSH-7 a call logged on a deal shows at the top of recent activity, naming the deal and its organization', async ({ page, request }) => {
  const deals = await getJson<Deal[]>(request, '/deals')
  const deal = deals.find((item) => item.name === 'Office fit-out')!
  await page.goto(`/deals/${deal.id}`)
  await logCall(page, 'Walked the site with the facilities team')

  await page.getByRole('navigation').getByRole('link', { name: 'Dashboard' }).click()
  const recent = page.getByRole('list', { name: 'Recent activity' }).getByRole('listitem')
  await expect(recent.first()).toContainText('Walked the site with the facilities team')
  await expect(recent.first()).toContainText('Office fit-out')
  await expect(recent.first()).toContainText('Harbour Logistics')
  await expect(recent.first()).toContainText('Today')
})
