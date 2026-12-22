import type { Page } from '@playwright/test'
import { expect, test } from './fixtures'
import { getJson } from './helpers/api'

type Named = { id: number; name: string; organization_name?: string }

const box = (page: Page) => page.getByRole('combobox', { name: 'Search organizations, contacts and deals' })
const results = (page: Page) => page.getByRole('listbox', { name: 'Search results' })

/** The first word of a name and the start of the second, in small letters: enough to find it, and not the whole name. */
const partOf = (name: string) => {
  const [first, second = ''] = name.toLowerCase().split(' ')
  return `${first} ${second.slice(0, 2)}`.trim()
}

for (const [table, group] of [
  ['organizations', 'Organizations'],
  ['contacts', 'Contacts'],
  ['deals', 'Deals'],
]) {
  test(`SRCH-1 to SRCH-4 part of a name finds a record under ${group}, and a click opens it`, async ({ page, request }) => {
    const [record] = await getJson<Named[]>(request, `/${table}`)
    await page.goto('/')
    await box(page).fill(partOf(record.name))

    const option = results(page).getByRole('group', { name: group }).getByRole('option', { name: record.name })
    if (record.organization_name) await expect(option).toContainText(record.organization_name)
    await option.click()

    await expect(page).toHaveURL(new RegExp(`/${table}/${record.id}$`))
    await expect(page.getByRole('heading', { level: 1, name: record.name })).toBeVisible()
    await expect(box(page)).toHaveValue('')
    await expect(results(page)).toHaveCount(0)
  })
}

test('SRCH-3 each group shows five, then says how many more there are', async ({ page, request }) => {
  const contacts = await getJson<Named[]>(request, '/contacts')
  const matching = contacts.filter((contact) => contact.name.toLowerCase().includes('a'))
  const names = matching.map((contact) => contact.name).sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase()))
  await page.goto('/')
  await box(page).fill('a')

  const group = results(page).getByRole('group', { name: 'Contacts' })
  await expect(group.getByRole('option')).toHaveCount(5)
  // Each row is a name and then its organization, in name order.
  await expect(group.getByRole('option')).toContainText(names.slice(0, 5))
  await expect(group).toContainText(`${matching.length - 5} more. Type more to narrow it down.`)
})

test('SRCH-4 the keyboard chooses a result and opens it, and Escape closes the list', async ({ page }) => {
  await page.goto('/contacts')
  await box(page).fill('harb log')
  await expect(results(page)).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(results(page)).toHaveCount(0)
  await expect(box(page)).toHaveValue('harb log')

  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('ArrowDown')
  await expect(results(page).getByRole('option', { selected: true })).toContainText('Harbour Logistics')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { level: 1, name: 'Harbour Logistics' })).toBeVisible()
  await expect(box(page)).toHaveValue('')
})

test('SRCH-5 nothing found and a failed search are both said in words', async ({ page, guard }) => {
  guard.allowConsole(/500 \(Internal Server Error\)/)
  await page.goto('/')
  await box(page).fill('zzzz')
  await expect(page.getByRole('status').filter({ hasText: 'Nothing matches "zzzz".' })).toBeVisible()

  await page.route('**/api/search*', (route) => route.fulfill({ status: 500, json: { detail: 'No.' } }))
  await box(page).fill('harbour')
  await expect(page.getByRole('status').filter({ hasText: "Search isn't working. Try again." })).toBeVisible()
})

test('SRCH-1 the box is on every screen', async ({ page, request }) => {
  const [organization] = await getJson<Named[]>(request, '/organizations')
  for (const path of ['/', '/organizations', '/contacts', '/deals', '/pipeline', `/organizations/${organization.id}`, '/no-such-page']) {
    await page.goto(path)
    await expect(box(page), path).toBeInViewport()
  }
})

test.describe('at 1280 by 720, where the pipeline scrolls sideways', () => {
  test.use({ viewport: { width: 1280, height: 720 } })

  test('2.6 the top bar stays put while the board and its title move', async ({ page }) => {
    await page.goto('/pipeline')
    await expect(page.locator('[data-deal]').first()).toBeVisible()
    const title = page.getByRole('heading', { level: 1, name: 'Pipeline' })
    const before = { box: (await box(page).boundingBox())!, title: (await title.boundingBox())! }

    await page.evaluate(() => scrollTo(100000, 0))
    await expect.poll(() => page.evaluate(() => scrollX)).toBeGreaterThan(300)

    expect(await box(page).boundingBox()).toEqual(before.box)
    expect((await title.boundingBox())!.x).toBeLessThan(before.title.x - 300)
    // And the results open where the box is.
    await box(page).fill('harbour')
    await expect(results(page)).toBeInViewport({ ratio: 1 })
  })
})
