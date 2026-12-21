import type { Page } from '@playwright/test'
import { expect, test } from './fixtures'
import { card, column, dragCard, gap, idsIn, keyboardMove, lift } from './helpers/drag'
import { getJson } from './helpers/api'

type Deal = {
  id: number
  name: string
  organization_name: string
  contact_id: number
  contact_name: string
  stage: string
  value: number
  probability: number
  close_date: string | null
  position: number
}
type Contact = { id: number; name: string; status: string }
type Entry = { kind: string; from_stage: string | null; to_stage: string | null }

const STAGES = [
  { key: 'new', name: 'New' },
  { key: 'qualified', name: 'Qualified' },
  { key: 'proposal', name: 'Proposal' },
  { key: 'negotiation', name: 'Negotiation' },
  { key: 'won', name: 'Won' },
  { key: 'lost', name: 'Lost' },
]
const OPEN = new Set(['new', 'qualified', 'proposal', 'negotiation'])
const TODAY = '2026-06-15'

// All six columns fit at this size, so no drag needs the window to scroll. The 1280 test below sets its own.
test.use({ viewport: { width: 1920, height: 1080 } })

const money = (value: number) => `USD ${value.toLocaleString('en-US')}`
/** RUL-10, worked out here with whole numbers: the sum of value times probability, rounded once, half up. */
const expectedRevenue = (deals: Deal[]) => Math.floor((deals.reduce((sum, deal) => sum + deal.value * deal.probability, 0) + 50) / 100)
const sum = (deals: Deal[]) => deals.reduce((total, deal) => total + deal.value, 0)
const inStage = (deals: Deal[], stage: string) => deals.filter((deal) => deal.stage === stage).sort((a, b) => a.position - b.position)

const toastRegion = (page: Page) => page.getByRole('region', { name: /Notifications/ })
const total = (page: Page, stage: string) => column(page, stage).locator('p[aria-label^="Total"]')
const count = (page: Page, stage: string) => column(page, stage).getByLabel(/ deals$/)
/** The color a node is painted, as red, green, blue and alpha. Drawing it on a canvas turns any CSS color format into numbers. */
const pixel = (node: Element) => {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 1
  const context = canvas.getContext('2d')!
  context.fillStyle = getComputedStyle(node).backgroundColor
  context.fillRect(0, 0, 1, 1)
  return Array.from(context.getImageData(0, 0, 1, 1).data)
}
const topFigure = (page: Page, name: string) => page.getByRole('group', { name }).locator('b')

async function board(page: Page) {
  await page.goto('/pipeline')
  await expect(page.getByRole('heading', { level: 1, name: 'Pipeline' })).toBeVisible()
  await expect(page.locator('[data-deal]').first()).toBeVisible()
}

/** The first deal in `stage` whose main contact is not a customer yet, so a move to Won makes them one. */
async function dealWithoutCustomer(request: Parameters<typeof getJson>[0], stage: string) {
  const [deals, contacts] = await Promise.all([getJson<Deal[]>(request, '/deals'), getJson<Contact[]>(request, '/contacts')])
  const deal = inStage(deals, stage).find((item) => contacts.find((contact) => contact.id === item.contact_id)?.status !== 'customer')
  if (!deal) throw new Error(`Every deal at ${stage} has a customer as main contact`)
  return { deal, contact: contacts.find((item) => item.id === deal.contact_id)! }
}

test('PIP-1 six columns in order, each with the count and total of its deals, and the cards in saved order', async ({ page, request }) => {
  const deals = await getJson<Deal[]>(request, '/deals')
  await board(page)

  await expect(page.locator('section[data-stage] > header h2')).toHaveText(STAGES.map((stage) => stage.name))
  for (const stage of STAGES) {
    const there = inStage(deals, stage.key)
    await expect(count(page, stage.key)).toHaveText(String(there.length))
    await expect(total(page, stage.key)).toHaveText(money(sum(there)))
    expect(await idsIn(page, stage.key), `${stage.name} keeps the saved order`).toEqual(there.map((deal) => deal.id))
  }
})

test('PIP-5 open columns show expected revenue, closed ones say to date, and the top shows open value and expected revenue', async ({ page, request }) => {
  const deals = await getJson<Deal[]>(request, '/deals')
  await board(page)

  for (const stage of STAGES.filter((item) => OPEN.has(item.key))) {
    await expect(column(page, stage.key).getByText(/^Expected USD/)).toHaveText(`Expected ${money(expectedRevenue(inStage(deals, stage.key)))}`)
  }
  await expect(column(page, 'won').getByText('Won to date')).toBeVisible()
  await expect(column(page, 'lost').getByText('Lost to date')).toBeVisible()
  await expect(column(page, 'won').getByText(/^Expected/)).toHaveCount(0)

  // Closed deals are left out of both top figures.
  const open = deals.filter((deal) => OPEN.has(deal.stage))
  await expect(topFigure(page, 'Open value')).toHaveText(money(sum(open)))
  await expect(topFigure(page, 'Expected revenue')).toHaveText(money(expectedRevenue(open)))
  await expect(page.getByText(`${open.length} open deals, ${money(sum(open))} in play`)).toBeVisible()
})

test('PIP-2 a card shows the name, organization, main contact, value, probability and close date, and a click opens the deal', async ({ page, request }) => {
  const deals = await getJson<Deal[]>(request, '/deals')
  const deal = inStage(deals, 'proposal')[1]
  await board(page)

  const shown = card(page, deal.id)
  await expect(shown).toContainText(deal.name)
  await expect(shown).toContainText(`${deal.organization_name} · ${deal.contact_name}`)
  await expect(shown).toContainText(money(deal.value))
  await expect(shown).toContainText(`${deal.probability}%`)
  await expect(shown).toContainText(/\d{1,2} \w{3} 2026/)
  // The ring is a drawing next to the number. It has no words of its own, so the number is what is read out.
  await expect(shown.locator('svg[aria-hidden="true"]').first()).toBeVisible()

  await shown.click()
  await expect(page).toHaveURL(`/deals/${deal.id}`)
  await expect(page.getByRole('heading', { level: 1, name: deal.name })).toBeVisible()
})

test('PIP-2 and RUL-8 the Late chip is on every late open card and on no other', async ({ page, request }) => {
  const deals = await getJson<Deal[]>(request, '/deals')
  await board(page)

  const late = deals.filter((deal) => OPEN.has(deal.stage) && deal.close_date !== null && deal.close_date < TODAY)
  expect(late.length, 'The sample data has late deals to look at').toBeGreaterThan(0)
  for (const deal of deals) {
    const chip = card(page, deal.id).getByText('Late', { exact: true })
    await expect(chip).toHaveCount(late.some((item) => item.id === deal.id) ? 1 : 0)
  }
  // Won and Lost deals can have old dates and are never late.
  expect(deals.some((deal) => !OPEN.has(deal.stage) && deal.close_date !== null && deal.close_date < TODAY)).toBe(true)
  await expect(page.locator('section[data-stage="won"], section[data-stage="lost"]').getByText('Late', { exact: true })).toHaveCount(0)
})

test('PIP-2 the Late chip is 20 px high, the height of the date line, so a late card is no taller than the others', async ({ page }) => {
  await board(page)
  const heights = await page.locator('[data-deal]').getByText('Late', { exact: true }).evaluateAll((chips) => chips.map((chip) => chip.getBoundingClientRect().height))
  expect(heights.length, 'The sample data has late cards to measure').toBeGreaterThan(0)
  for (const height of heights) expect(height).toBe(20)
})

test('PIP-3, PIP-5 and PIP-8 dragging to Won changes the figures at once, then says what the server did, and it stays after a reload', async ({ page, request }) => {
  const { deal, contact } = await dealWithoutCustomer(request, 'negotiation')
  const before = await getJson<Deal[]>(request, '/deals')
  const open = before.filter((item) => OPEN.has(item.stage) && item.id !== deal.id)
  await board(page)

  // Hold the answer back, so the figures can only have changed because the card did.
  await page.route('**/api/deals/*/move', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1500))
    await route.continue()
  })
  await dragCard(page, deal.id, { stage: 'won', index: 0 })

  const negotiation = inStage(before, 'negotiation').filter((item) => item.id !== deal.id)
  await expect(count(page, 'negotiation')).toHaveText(String(negotiation.length), { timeout: 1000 })
  await expect(total(page, 'negotiation')).toHaveText(money(sum(negotiation)), { timeout: 1000 })
  await expect(column(page, 'negotiation').getByText(/^Expected USD/)).toHaveText(`Expected ${money(expectedRevenue(negotiation))}`, { timeout: 1000 })
  await expect(total(page, 'won')).toHaveText(money(sum(inStage(before, 'won')) + deal.value), { timeout: 1000 })
  await expect(topFigure(page, 'Open value')).toHaveText(money(sum(open)), { timeout: 1000 })
  await expect(topFigure(page, 'Expected revenue')).toHaveText(money(expectedRevenue(open)), { timeout: 1000 })
  expect(await idsIn(page, 'won')).toEqual([deal.id, ...inStage(before, 'won').map((item) => item.id)])
  await expect(card(page, deal.id)).toContainText('100%')
  await expect(toastRegion(page).getByText(/^Moved to Won/)).toHaveCount(0)

  // PIP-8: the server's answer arrives, and the toast says what it did.
  await expect(toastRegion(page).getByText(`Moved to Won. Close date set to 15 Jun 2026. ${contact.name} is now a customer.`)).toBeVisible()

  await page.unrouteAll({ behavior: 'wait' })
  await page.reload()
  await expect(card(page, deal.id)).toBeVisible()
  expect((await idsIn(page, 'won'))[0]).toBe(deal.id)
  const [saved, customer] = await Promise.all([getJson<Deal>(request, `/deals/${deal.id}`), getJson<Contact>(request, `/contacts/${contact.id}`)])
  expect(saved).toMatchObject({ stage: 'won', probability: 100, close_date: TODAY })
  expect(customer.status).toBe('customer')
  await expect(card(page, deal.id)).toContainText('15 Jun 2026')
})

test('PIP-3 dropping in the middle of another column puts the card there, with that stage’s usual probability, and it stays after a reload', async ({ page, request }) => {
  const before = await getJson<Deal[]>(request, '/deals')
  const moved = inStage(before, 'new')[1]
  const qualified = inStage(before, 'qualified')
  await board(page)

  await dragCard(page, moved.id, { stage: 'qualified', index: 2 })
  const wanted = [qualified[0].id, qualified[1].id, moved.id, ...qualified.slice(2).map((deal) => deal.id)]
  expect(await idsIn(page, 'qualified')).toEqual(wanted)
  await expect(card(page, moved.id)).toContainText('20%')
  // Nothing closed and no new customer, so no toast.
  await expect(toastRegion(page).getByText(/^Moved to/)).toHaveCount(0)

  await expect.poll(async () => (await getJson<Deal>(request, `/deals/${moved.id}`)).stage).toBe('qualified')
  await page.reload()
  await expect(card(page, moved.id)).toBeVisible()
  expect(await idsIn(page, 'qualified')).toEqual(wanted)
  expect(await idsIn(page, 'new')).toEqual(inStage(before, 'new').filter((deal) => deal.id !== moved.id).map((deal) => deal.id))
  const after = await getJson<Deal[]>(request, '/deals')
  expect(inStage(after, 'qualified').map((deal) => deal.id)).toEqual(wanted)
  expect(await getJson<Deal>(request, `/deals/${moved.id}`)).toMatchObject({ stage: 'qualified', probability: 20 })
})

test('PIP-3 moving a card inside its column changes the order only: no stage entry, and a hand-set probability stays', async ({ page, request }) => {
  const before = await getJson<Deal[]>(request, '/deals')
  const proposal = inStage(before, 'proposal')
  const moved = proposal.find((deal) => deal.probability !== 40)
  if (!moved) throw new Error('The sample data has a Proposal deal with a probability set by hand')
  const from = proposal.indexOf(moved)
  const to = from < 2 ? from + 2 : 0
  const timeline = await getJson<Entry[]>(request, `/deals/${moved.id}/timeline`)
  await board(page)

  await dragCard(page, moved.id, { stage: 'proposal', index: to })
  const wanted = proposal.filter((deal) => deal.id !== moved.id).map((deal) => deal.id)
  wanted.splice(to, 0, moved.id)
  expect(await idsIn(page, 'proposal')).toEqual(wanted)
  await expect(card(page, moved.id)).toContainText(`${moved.probability}%`)
  await expect(toastRegion(page).getByText(/^Moved to/)).toHaveCount(0)

  await expect.poll(async () => inStage(await getJson<Deal[]>(request, '/deals'), 'proposal').map((deal) => deal.id)).toEqual(wanted)
  expect(await getJson<Deal>(request, `/deals/${moved.id}`)).toMatchObject({ stage: 'proposal', probability: moved.probability, close_date: moved.close_date })
  expect(await getJson<Entry[]>(request, `/deals/${moved.id}/timeline`)).toHaveLength(timeline.length)
  await page.reload()
  await expect(card(page, moved.id)).toBeVisible()
  expect(await idsIn(page, 'proposal')).toEqual(wanted)
})

test('PIP-3 and PIP-8 dragging to Lost sets probability 0 and today’s date, and the toast says so', async ({ page, request }) => {
  const before = await getJson<Deal[]>(request, '/deals')
  const moved = inStage(before, 'qualified')[0]
  await board(page)

  await dragCard(page, moved.id, { stage: 'lost', index: 0 })
  await expect(toastRegion(page).getByText('Moved to Lost. Close date set to 15 Jun 2026.')).toBeVisible()
  expect((await idsIn(page, 'lost'))[0]).toBe(moved.id)
  await expect(card(page, moved.id)).toContainText('0%')
  await expect(total(page, 'lost')).toHaveText(money(sum(inStage(before, 'lost')) + moved.value))

  await page.reload()
  await expect(card(page, moved.id)).toBeVisible()
  expect((await idsIn(page, 'lost'))[0]).toBe(moved.id)
  expect(await getJson<Deal>(request, `/deals/${moved.id}`)).toMatchObject({ stage: 'lost', probability: 0, close_date: TODAY })
  // Lost never makes a customer.
  const contacts = await getJson<Contact[]>(request, '/contacts')
  const contact = contacts.find((item) => item.id === moved.contact_id)!
  expect(contact.status).not.toBe('customer')
})

test('PIP-3 a carried card is tilted, a Sea Green gap shows where it will land, the column under it turns Sea Green, and Escape cancels', async ({ page, request }) => {
  const before = await getJson<Deal[]>(request, '/deals')
  const moved = inStage(before, 'negotiation')[0]
  await board(page)
  const moves: string[] = []
  page.on('request', (item) => item.url().endsWith('/move') && moves.push(item.url()))

  const start = await lift(page, moved.id)
  const other = await column(page, 'qualified').boundingBox()
  await page.mouse.move(other!.x + other!.width / 2, start.y, { steps: 30 })
  await page.waitForTimeout(300)

  await expect(card(page, moved.id)).toHaveAttribute('style', /rotate\(2deg\)/)
  const list = column(page, 'qualified').locator('[data-rfd-droppable-id]')
  // The gap is drawn in the column under the card, and only there. It sits in the slot the other cards slid aside to make.
  const landing = list.locator('[data-landing-gap]')
  await expect(landing).toHaveCount(1)
  await expect(page.locator('[data-landing-gap]')).toHaveCount(1)
  const hole = (await landing.boundingBox())!
  for (const other of await list.locator('[data-deal]').all()) {
    const box = (await other.boundingBox())!
    const overlap = Math.min(hole.y + hole.height, box.y + box.height) - Math.max(hole.y, box.y)
    expect(overlap, 'No card is on top of the gap').toBeLessThanOrEqual(1)
  }
  const colors = await Promise.all([
    landing.evaluate(pixel),
    list.evaluate(pixel),
    column(page, 'new').locator('[data-rfd-droppable-id]').evaluate(pixel),
  ])
  const [gapColor, overColor, otherColor] = colors
  expect(otherColor[3], 'A column nothing is over has no tint').toBe(0)
  for (const [name, [red, green, blue, alpha]] of [['The gap', gapColor], ['The column under the card', overColor]] as const) {
    expect(alpha, `${name} is filled`).toBe(255)
    expect(green - red >= 25 && green >= blue, `${name} is a Sea Green tint (red ${red}, green ${green}, blue ${blue})`).toBe(true)
  }

  await page.keyboard.press('Escape')
  await page.mouse.up()
  await expect(gap(page)).toHaveCount(0)
  expect(await idsIn(page, 'negotiation')).toEqual(inStage(before, 'negotiation').map((deal) => deal.id))
  expect(await idsIn(page, 'qualified')).toEqual(inStage(before, 'qualified').map((deal) => deal.id))
  await page.waitForTimeout(300)
  expect(moves, 'No move was sent').toEqual([])
  expect((await getJson<Deal>(request, `/deals/${moved.id}`)).stage).toBe('negotiation')
})

test('PIP-4 a card moves with the keyboard: Space picks it up, arrows move it, Space drops it', async ({ page, request }) => {
  const before = await getJson<Deal[]>(request, '/deals')
  const moved = inStage(before, 'new')[0]
  const qualified = inStage(before, 'qualified')
  await board(page)

  // Down twice inside the column, then Space.
  await keyboardMove(page, moved.id, ['ArrowDown', 'ArrowDown'])
  const rest = inStage(before, 'new').filter((deal) => deal.id !== moved.id).map((deal) => deal.id)
  rest.splice(2, 0, moved.id)
  expect(await idsIn(page, 'new')).toEqual(rest)
  await expect(card(page, moved.id)).toContainText('5%')

  // Right into the next column: the card goes in at the same height, and takes the stage's usual probability.
  await keyboardMove(page, moved.id, ['ArrowRight'])
  await expect(column(page, 'qualified').locator(`[data-deal="${moved.id}"]`)).toBeVisible()
  expect(await idsIn(page, 'qualified')).toHaveLength(qualified.length + 1)
  await expect(card(page, moved.id)).toContainText('20%')

  await expect.poll(async () => (await getJson<Deal>(request, `/deals/${moved.id}`)).stage).toBe('qualified')
  const saved = await getJson<Deal[]>(request, '/deals')
  expect(inStage(saved, 'qualified').map((deal) => deal.id)).toEqual(await idsIn(page, 'qualified'))
  expect(inStage(saved, 'new').map((deal) => deal.id)).toEqual(await idsIn(page, 'new'))
})

test('PIP-6 the plus button opens the deal form at that stage, and the new deal goes to the top of the column', async ({ page, request }) => {
  const before = await getJson<Deal[]>(request, '/deals')
  await board(page)

  await page.getByRole('button', { name: 'Add deal in Negotiation' }).click()
  const dialog = page.getByRole('dialog', { name: 'Add deal' })
  await expect(dialog.getByLabel('Stage')).toHaveValue('negotiation')
  await expect(dialog.getByLabel('Probability')).toHaveValue('70')
  await dialog.getByLabel('Name').fill('Depot lighting')
  await dialog.getByLabel('Organization').selectOption({ label: 'Bluegate Construction' })
  await dialog.getByLabel('Main contact').selectOption({ index: 1 })
  await dialog.getByLabel('Value (USD)').fill('12500')
  await dialog.getByRole('button', { name: 'Save' }).click()

  await expect(toastRegion(page).getByText('Deal added.')).toBeVisible()
  await expect(dialog).toBeHidden()
  const created = (await getJson<Deal[]>(request, '/deals')).find((deal) => deal.name === 'Depot lighting')!
  expect(created.stage).toBe('negotiation')
  const wanted = [created.id, ...inStage(before, 'negotiation').map((deal) => deal.id)]
  await expect.poll(() => idsIn(page, 'negotiation')).toEqual(wanted)
  await expect(count(page, 'negotiation')).toHaveText(String(wanted.length))
  await expect(total(page, 'negotiation')).toHaveText(money(sum(inStage(before, 'negotiation')) + 12500))
})

test('PIP-6 the Add deal button at the top opens the deal form at New', async ({ page }) => {
  await board(page)
  await page.getByRole('button', { name: 'Add deal', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Add deal' })
  await expect(dialog.getByLabel('Stage')).toHaveValue('new')
  await expect(dialog.getByLabel('Probability')).toHaveValue('5')
  // Every column has its own plus button, named for its stage.
  await dialog.getByRole('button', { name: 'Cancel' }).click()
  for (const stage of STAGES) await expect(page.getByRole('button', { name: `Add deal in ${stage.name}` })).toBeVisible()
  // Opening it from a column and then from the top does not keep the column’s stage.
  await page.getByRole('button', { name: 'Add deal in Lost' }).click()
  await expect(page.getByRole('dialog', { name: 'Add deal' }).getByLabel('Stage')).toHaveValue('lost')
  await page.getByRole('dialog', { name: 'Add deal' }).getByRole('button', { name: 'Cancel' }).click()
  await page.getByRole('button', { name: 'Add deal', exact: true }).click()
  await expect(page.getByRole('dialog', { name: 'Add deal' }).getByLabel('Stage')).toHaveValue('new')
})

test('PIP-7 a move that fails puts the card back and says the move did not go through', async ({ page, request, guard }) => {
  guard.allowConsole(/500/)
  const before = await getJson<Deal[]>(request, '/deals')
  const moved = inStage(before, 'negotiation')[0]
  await board(page)
  await page.route('**/api/deals/*/move', (route) => route.fulfill({ status: 500, contentType: 'application/json', body: '{"detail":"The server broke."}' }))

  await dragCard(page, moved.id, { stage: 'won', index: 0 })
  await expect(toastRegion(page).getByText('The move did not go through. The card is back where it was.')).toBeVisible()
  await expect(column(page, 'negotiation').locator(`[data-deal="${moved.id}"]`)).toBeVisible()
  expect(await idsIn(page, 'negotiation')).toEqual(inStage(before, 'negotiation').map((deal) => deal.id))
  expect(await idsIn(page, 'won')).toEqual(inStage(before, 'won').map((deal) => deal.id))
  await expect(total(page, 'negotiation')).toHaveText(money(sum(inStage(before, 'negotiation'))))
  await expect(topFigure(page, 'Open value')).toHaveText(money(sum(before.filter((deal) => OPEN.has(deal.stage)))))
  expect(await getJson<Deal>(request, `/deals/${moved.id}`)).toMatchObject({ stage: 'negotiation' })
})

test('PIP-3 two quick drops are sent one after the other, so the second cannot overtake the first', async ({ page, request }) => {
  const before = await getJson<Deal[]>(request, '/deals')
  const first = inStage(before, 'negotiation')[0]
  const second = inStage(before, 'proposal')[0]
  await board(page)

  const log: string[] = []
  page.on('request', (item) => /\/deals\/\d+\/move$/.test(item.url()) && log.push(`start ${item.url().match(/deals\/(\d+)/)![1]}`))
  page.on('response', (item) => /\/deals\/\d+\/move$/.test(item.url()) && log.push(`end ${item.url().match(/deals\/(\d+)/)![1]}`))
  // The first answer is slow enough that the second drop happens while it is still on its way. The second one is quick.
  let answered = 0
  await page.route('**/api/deals/*/move', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, answered++ === 0 ? 6000 : 200))
    await route.continue()
  })

  await dragCard(page, first.id, { stage: 'won', index: 0 })
  await dragCard(page, second.id, { stage: 'lost', index: 0 })
  expect(log, 'The second drop happened before the first answer came back').toEqual([`start ${first.id}`])
  await expect.poll(() => log.length, { timeout: 15_000 }).toBe(4)
  expect(log).toEqual([`start ${first.id}`, `end ${first.id}`, `start ${second.id}`, `end ${second.id}`])

  await page.unrouteAll({ behavior: 'wait' })
  const saved = await getJson<Deal[]>(request, '/deals')
  expect(saved.find((deal) => deal.id === first.id)).toMatchObject({ stage: 'won', probability: 100 })
  expect(saved.find((deal) => deal.id === second.id)).toMatchObject({ stage: 'lost', probability: 0 })
  expect(inStage(saved, 'won')[0].id).toBe(first.id)
  expect(inStage(saved, 'lost')[0].id).toBe(second.id)
})

test.describe('at 1280 by 720', () => {
  test.use({ viewport: { width: 1280, height: 720 } })

  test('PIP-1 the window scrolls sideways, the rail stays in view, and each column scrolls up and down on its own', async ({ page }) => {
    await board(page)
    const sizes = await page.evaluate(() => ({ wide: document.documentElement.scrollWidth, window: document.documentElement.clientWidth, tall: document.documentElement.scrollHeight, high: innerHeight }))
    expect(sizes.wide, 'Six columns do not fit, so the window scrolls sideways').toBeGreaterThan(sizes.window)
    expect(sizes.tall, 'The page itself does not scroll up and down').toBe(sizes.high)

    // The rail stays where it is while the board moves.
    const rail = page.getByRole('navigation', { name: 'Sections' })
    const before = await rail.boundingBox()
    await page.evaluate(() => scrollTo(100000, 0))
    await expect.poll(() => page.evaluate(() => scrollX)).toBeGreaterThan(300)
    expect(await rail.boundingBox()).toEqual(before)
    await expect(column(page, 'lost')).toBeInViewport({ ratio: 1 })

    // A column with many cards scrolls inside itself, and the header stays.
    const won = column(page, 'won')
    const header = await won.locator('header').boundingBox()
    await won.locator('[data-rfd-droppable-id]').hover()
    await page.mouse.wheel(0, 600)
    await expect.poll(() => won.locator('[data-rfd-droppable-id]').evaluate((node) => node.scrollTop)).toBeGreaterThan(300)
    expect(await won.locator('header').boundingBox()).toEqual(header)
    expect(await page.evaluate(() => scrollY)).toBe(0)
  })

  test('PIP-1 every column is 232 px wide whatever the cards say, so the fifth column shows at the edge', async ({ page }) => {
    await board(page)
    for (const { key } of STAGES) expect((await column(page, key).boundingBox())!.width, `the ${key} column`).toBeCloseTo(232, 0)
    // Four columns fit. The fifth starts inside the window and runs past it, which tells the eye the board goes on.
    const won = (await column(page, 'won').boundingBox())!
    expect(won.x).toBeLessThan(1280)
    expect(won.x + won.width).toBeGreaterThan(1280)
  })

  test('PIP-3 a card can be dragged across a window that scrolls sideways', async ({ page, request }) => {
    const before = await getJson<Deal[]>(request, '/deals')
    const moved = inStage(before, 'negotiation')[0]
    await board(page)
    await page.evaluate(() => scrollTo(100000, 0))
    await expect.poll(() => page.evaluate(() => scrollX)).toBeGreaterThan(300)

    // Negotiation, Won and Lost are in view after the scroll. The drop is on Won.
    await dragCard(page, moved.id, { stage: 'won', index: 0 })
    expect((await idsIn(page, 'won'))[0]).toBe(moved.id)
    await expect.poll(async () => (await getJson<Deal>(request, `/deals/${moved.id}`)).stage).toBe('won')
  })
})
