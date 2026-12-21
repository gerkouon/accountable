import type { Page } from '@playwright/test'
import { expect, test } from './fixtures'
import { getJson } from './helpers/api'
import { readDb } from './helpers/db'

// The test run's fixed date (a Monday).
const TODAY = '2026-06-15'
const STAGES = ['new', 'qualified', 'proposal', 'negotiation', 'won', 'lost'] as const
const OPEN = ['new', 'qualified', 'proposal', 'negotiation'] as const
const NAMES: Record<string, string> = { new: 'New', qualified: 'Qualified', proposal: 'Proposal', negotiation: 'Negotiation', won: 'Won', lost: 'Lost' }

type Deal = { id: number; name: string; stage: string; value: number; probability: number; close_date: string | null }

const number = (value: number) => value.toLocaleString('en-US')
/** `USD 843,500`, where the figure is drawn as `USD` and the number side by side. */
const usd = (value: number) => new RegExp(`^USD\\s?${number(value)}$`)
const plural = (count: number, word: string) => `${number(count)} ${word}${count === 1 ? '' : 's'}`
/** Round half up, once, after summing (RUL-10). */
const expected = (deals: Deal[]) => Math.floor((deals.reduce((sum, deal) => sum + deal.value * deal.probability, 0) + 50) / 100)

const tile = (page: Page, name: string) => page.getByRole('region', { name, exact: true })
/** The big money figure of a tile. */
const figure = (page: Page, name: string) => tile(page, name).locator('p', { hasText: /^USD\s/ })
const panel = (page: Page, title: string) => page.locator('section', { has: page.getByRole('heading', { name: title, level: 2, exact: true }) })

function dayNumber(date: string) {
  const [year, month, day] = date.split('-').map(Number)
  return Date.UTC(year, month - 1, day) / 86_400_000
}

/** A follow-up's chip, worked out here: `9 days overdue`, `Today`, `Tomorrow`, `Tue 22 Dec`. */
function chipFor(date: string) {
  const diff = dayNumber(date) - dayNumber(TODAY)
  if (diff < 0) return `${-diff} ${diff === -1 ? 'day' : 'days'} overdue`
  if (diff === 0) return 'Today'
  if (diff === 1) return 'Tomorrow'
  const [, month, day] = date.split('-').map(Number)
  const weekday = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][new Date(dayNumber(date) * 86_400_000).getUTCDay()]
  return `${weekday} ${day} ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][month - 1]}`
}

function monthKeys(count: number) {
  const keys: string[] = []
  for (let back = count - 1; back >= 0; back--) {
    const index = 2026 * 12 + 5 - back
    keys.push(`${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}`)
  }
  return keys
}

function wonIn(deals: Deal[], keys: string[]) {
  return deals.filter((deal) => deal.stage === 'won' && deal.close_date && keys.includes(deal.close_date.slice(0, 7)))
}

test('DSH-2 the four figures equal numbers worked out from the deals and the follow-ups', async ({ page, request }) => {
  const deals = await getJson<Deal[]>(request, '/deals')
  const open = deals.filter((deal) => (OPEN as readonly string[]).includes(deal.stage))
  const won = wonIn(deals, monthKeys(6))
  const overdue = readDb((query) => query<{ n: number }>('select count(*) as n from activities where follow_up_date < ? and follow_up_done = 0', TODAY)[0].n)
  const late = open.filter((deal) => deal.close_date && deal.close_date < TODAY).length

  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Dashboard', level: 1 })).toBeVisible()
  await expect(page.getByText('Monday 15 June 2026')).toBeVisible()

  await expect(figure(page, 'Open pipeline')).toHaveText(usd(open.reduce((sum, deal) => sum + deal.value, 0)))
  await expect(tile(page, 'Open pipeline')).toContainText(plural(open.length, 'open deal'))
  await expect(figure(page, 'Expected revenue')).toHaveText(usd(expected(open)))
  await expect(tile(page, 'Expected revenue')).toContainText('Value times chance of close')
  await expect(figure(page, 'Won, last 6 months')).toHaveText(usd(won.reduce((sum, deal) => sum + deal.value, 0)))
  await expect(tile(page, 'Won, last 6 months')).toContainText(plural(won.length, 'deal'))
  const attention = tile(page, 'Needs attention')
  await expect(attention).toContainText(new RegExp(`${overdue}\\s*overdue follow-ups?`))
  await expect(attention).toContainText(new RegExp(`${late}\\s*late deals?`))
  expect(overdue).toBeGreaterThan(0)
  expect(late).toBeGreaterThan(0)
})

test('DSH-1 and DSH-3 the selector starts at 6 months, and the charts and the Won figures follow it', async ({ page, request }) => {
  const deals = await getJson<Deal[]>(request, '/deals')
  await page.goto('/')
  const selector = page.getByRole('radiogroup', { name: 'Months shown' })
  await expect(selector.getByRole('radio', { name: '6 months' })).toBeChecked()

  const line = panel(page, 'Revenue won by month')
  const bars = panel(page, 'Deals won by month')
  for (const months of [6, 3, 12, 6]) {
    await selector.getByRole('radio', { name: `${months} months` }).click()
    const keys = monthKeys(months)
    const won = wonIn(deals, keys)
    await expect(figure(page, `Won, last ${months} months`)).toHaveText(usd(won.reduce((sum, deal) => sum + deal.value, 0)))
    await expect(line).toContainText(`in ${months} months`)

    // One point on the line and one row in each chart's table for every month, empty months included.
    await expect(line.locator('[data-point]')).toHaveCount(months)
    const revenueRows = line.getByRole('table', { name: 'Revenue won by month' }).getByRole('row')
    await expect(revenueRows).toHaveCount(months + 1)
    const barRows = bars.getByRole('table', { name: 'Deals won by month' }).getByRole('row')
    await expect(barRows).toHaveCount(months + 1)

    for (const [index, key] of keys.entries()) {
      const inMonth = won.filter((deal) => deal.close_date!.startsWith(key))
      const revenueCell = revenueRows.nth(index + 1).getByRole('cell')
      await expect(revenueCell).toHaveText(inMonth.length ? `USD ${number(inMonth.reduce((sum, deal) => sum + deal.value, 0))}` : 'USD 0')
      await expect(barRows.nth(index + 1).getByRole('cell')).toHaveText(String(inMonth.length))
    }
  }
})

test('DSH-3 the line prints a value at each point up to 6 months, and only the highest and latest with 12', async ({ page }) => {
  await page.goto('/')
  const line = panel(page, 'Revenue won by month')
  await expect(line.locator('[data-point]')).toHaveCount(6)
  await expect(line.locator('svg text', { hasText: /^USD [\d,]+$/ })).toHaveCount(6)
  await page.getByRole('radio', { name: '12 months' }).click()
  await expect(line.locator('[data-point]')).toHaveCount(12)
  await expect(line.locator('svg text', { hasText: /^USD [\d,]+$/ })).toHaveCount(2)
})

test('DSH-4 the pipeline bar holds the four open stages, and its table matches the deals', async ({ page, request }) => {
  const deals = await getJson<Deal[]>(request, '/deals')
  const open = deals.filter((deal) => (OPEN as readonly string[]).includes(deal.stage))
  const totalValue = open.reduce((sum, deal) => sum + deal.value, 0)

  await page.goto('/')
  const section = panel(page, 'Open pipeline by stage')
  const segments = section.getByRole('list', { name: 'Open value by stage' }).getByRole('listitem')
  await expect(segments).toHaveCount(4)
  const table = section.getByRole('table')
  for (const [index, stage] of OPEN.entries()) {
    const inStage = open.filter((deal) => deal.stage === stage)
    const value = inStage.reduce((sum, deal) => sum + deal.value, 0)
    await expect(segments.nth(index)).toHaveAttribute('aria-label', `${NAMES[stage]}: USD ${number(value)}, expected USD ${number(expected(inStage))}`)
    const row = table.getByRole('row', { name: new RegExp(`^${NAMES[stage]} `) })
    await expect(row.getByRole('cell').nth(0)).toHaveText(String(inStage.length))
    await expect(row.getByRole('cell').nth(1)).toHaveText(`USD ${number(value)}`)
    await expect(row.getByRole('cell').nth(2)).toHaveText(`USD ${number(expected(inStage))}`)
    await expect(section).toContainText(`${NAMES[stage]} ${Math.round((value / totalValue) * 100)}%`)
  }
})

test('DSH-5 the funnel rows, deal counts and carried-on percentages, and the Lost total', async ({ page, request }) => {
  const deals = await getJson<Deal[]>(request, '/deals')
  const moves = readDb((query) => query<{ deal_id: number; from_stage: string; to_stage: string }>("select deal_id, from_stage, to_stage from activities where kind = 'stage_move'"))
  const rank = (stage: string) => STAGES.indexOf(stage as (typeof STAGES)[number])
  const furthest = (deal: Deal) => {
    const reached = [deal.stage, ...moves.filter((move) => move.deal_id === deal.id).flatMap((move) => [move.from_stage, move.to_stage])].filter((stage) => stage !== 'lost')
    return reached.reduce((best, stage) => (rank(stage) > rank(best) ? stage : best), 'new')
  }
  const reached = deals.map((deal) => ({ value: deal.value, at: rank(furthest(deal)) }))
  const lost = deals.filter((deal) => deal.stage === 'lost')

  await page.goto('/')
  const rows = panel(page, 'Sales funnel').getByRole('list', { name: 'Sales funnel' }).getByRole('listitem')
  await expect(rows).toHaveCount(5)
  let previous = 0
  for (const [index, stage] of (['new', 'qualified', 'proposal', 'negotiation', 'won'] as const).entries()) {
    const here = reached.filter((deal) => deal.at >= index)
    const value = here.reduce((sum, deal) => sum + deal.value, 0)
    const row = rows.nth(index)
    await expect(row).toContainText(NAMES[stage])
    await expect(row).toContainText(`USD ${number(value)}`)
    await expect(row).toContainText(plural(here.length, 'deal'))
    if (index === 0) await expect(row).not.toContainText('%')
    else await expect(row).toContainText(`${Math.round((value / previous) * 100)}%`)
    previous = value
  }
  await expect(panel(page, 'Sales funnel')).toContainText(`Lost: USD ${number(lost.reduce((sum, deal) => sum + deal.value, 0))} across ${plural(lost.length, 'deal')}`)
})

test('DSH-6 follow-ups: overdue first and oldest first, then the next 14 days, each with its chip', async ({ page }) => {
  const due = readDb((query) =>
    query<{ id: number; description: string; follow_up_date: string }>(
      'select id, description, follow_up_date from activities where follow_up_date is not null and follow_up_done = 0 and follow_up_date <= ? order by follow_up_date, id',
      new Date((dayNumber(TODAY) + 14) * 86_400_000).toISOString().slice(0, 10),
    ),
  )
  expect(due.length).toBeGreaterThanOrEqual(8)
  expect(due.some((item) => item.follow_up_date < TODAY)).toBe(true)

  await page.goto('/')
  const items = panel(page, 'Follow-ups').getByRole('list', { name: 'Follow-ups' }).getByRole('listitem')
  await expect(items).toHaveCount(due.length)
  for (const [index, item] of due.entries()) {
    await expect(items.nth(index)).toContainText(item.description)
    await expect(items.nth(index)).toContainText(chipFor(item.follow_up_date))
  }
})

test('DSH-7 recent activity shows the latest 10 entries, newest first, and each links to its contact or deal', async ({ page }) => {
  const latest = readDb((query) =>
    query<{ description: string; deal_id: number | null; contact_id: number | null }>(
      'select description, deal_id, contact_id from activities order by occurred_at desc, id desc limit 10',
    ),
  )
  await page.goto('/')
  const items = panel(page, 'Recent activity').getByRole('list', { name: 'Recent activity' }).getByRole('listitem')
  await expect(items).toHaveCount(10)
  for (const [index, entry] of latest.entries()) {
    await expect(items.nth(index)).toContainText(entry.description)
    const href = entry.deal_id !== null ? `/deals/${entry.deal_id}` : `/contacts/${entry.contact_id}`
    await expect(items.nth(index).getByRole('link')).toHaveAttribute('href', href)
  }
  await expect(items.first()).toContainText('Yesterday')
})

test('DSH-8 winning a deal in its form changes the Won and open figures by its value the next time the dashboard opens', async ({ page, request }) => {
  const deals = await getJson<Deal[]>(request, '/deals')
  const deal = deals.filter((item) => item.stage === 'negotiation').sort((a, b) => b.value - a.value)[0]
  const open = deals.filter((item) => (OPEN as readonly string[]).includes(item.stage))
  const wonBefore = wonIn(deals, monthKeys(6)).reduce((sum, item) => sum + item.value, 0)

  await page.goto('/')
  await expect(figure(page, 'Won, last 6 months')).toHaveText(usd(wonBefore))

  await page.getByRole('navigation').getByRole('link', { name: 'Deals' }).click()
  await page.getByRole('link', { name: deal.name, exact: true }).click()
  await expect(page).toHaveURL(new RegExp(`/deals/${deal.id}$`))
  await page.getByRole('button', { name: 'Edit', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: `Edit ${deal.name}` })
  await dialog.getByLabel('Stage').selectOption('won')
  await dialog.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByRole('region', { name: /Notifications/ }).getByText('Deal saved.')).toBeVisible()

  await page.getByRole('navigation').getByRole('link', { name: 'Dashboard' }).click()
  await expect(figure(page, 'Won, last 6 months')).toHaveText(usd(wonBefore + deal.value))
  await expect(figure(page, 'Open pipeline')).toHaveText(usd(open.reduce((sum, item) => sum + item.value, 0) - deal.value))
  await expect(tile(page, 'Open pipeline')).toContainText(plural(open.length - 1, 'open deal'))
  // The move is the newest entry, and it names the deal.
  const first = panel(page, 'Recent activity').getByRole('listitem').first()
  await expect(first).toContainText('Moved from Negotiation to Won')
  await expect(first.getByRole('link', { name: deal.name })).toBeVisible()
  await expect(panel(page, 'Sales funnel').getByRole('listitem').nth(4)).toContainText(/deals?/)
})

test('DSH-8 a new overdue follow-up raises the attention count by one, and appears in the list', async ({ page, request }) => {
  const before = readDb((query) => query<{ n: number }>('select count(*) as n from activities where follow_up_date < ? and follow_up_done = 0', TODAY)[0].n)
  const contacts = await getJson<{ id: number; name: string }[]>(request, '/contacts')
  const contact = contacts.find((item) => item.name === 'Marcus Boyd')!

  await page.goto('/')
  await expect(tile(page, 'Needs attention')).toContainText(new RegExp(`${before}\\s*overdue follow-ups`))

  await page.getByRole('navigation').getByRole('link', { name: 'Contacts' }).click()
  await page.getByRole('link', { name: contact.name, exact: true }).click()
  await page.getByRole('button', { name: 'Log activity' }).click()
  const dialog = page.getByRole('dialog', { name: 'Log activity' })
  await dialog.getByLabel('Description').fill('Send the signed agreement back')
  await dialog.getByLabel('Follow-up date').fill('2026-06-12')
  await dialog.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByRole('region', { name: /Notifications/ }).getByText('Activity logged.')).toBeVisible()

  await page.getByRole('navigation').getByRole('link', { name: 'Dashboard' }).click()
  await expect(tile(page, 'Needs attention')).toContainText(new RegExp(`${before + 1}\\s*overdue follow-ups`))
  const items = panel(page, 'Follow-ups').getByRole('listitem')
  await expect(items.filter({ hasText: 'Send the signed agreement back' })).toContainText('3 days overdue')
  await expect(items.filter({ hasText: 'Send the signed agreement back' })).toContainText('Marcus Boyd')
})

test('DSH-1 to DSH-7 the dashboard shows no console problem and leaves nothing cut off at 1440 by 900', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/')
  await expect(panel(page, 'Recent activity').getByRole('listitem')).toHaveCount(10)
  const overflowing = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)
  expect(overflowing).toBe(false)
})
