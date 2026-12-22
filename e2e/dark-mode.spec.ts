import type { Page } from '@playwright/test'
import { expect, test } from './fixtures'
import { getJson } from './helpers/api'
import { DARK, accountButton, chooseDark, expectChosen, expectMode, holdAppScript, looks, pickTheme } from './helpers/theme'

const body = (page: Page) => page.locator('body')

test.describe('on a device set to dark', () => {
  test.use({ colorScheme: 'dark' })

  test('THM-1 the app opens light, also on a device set to dark', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByTestId('revenue-line')).toBeVisible()
    await expectMode(page, 'light')
    await expect(body(page)).toHaveCSS('background-color', 'rgb(240, 244, 245)')
    await expectChosen(page, 'Light')
  })

  test('THM-1 System follows the device, and changes with it while the app is open', async ({ page }) => {
    await page.goto('/')
    await pickTheme(page, 'System')
    await expectMode(page, 'dark')
    await page.emulateMedia({ colorScheme: 'light' })
    await expectMode(page, 'light')
    await expect(body(page)).toHaveCSS('background-color', 'rgb(240, 244, 245)')
    await page.emulateMedia({ colorScheme: 'dark' })
    await expectMode(page, 'dark')

    // After a reload it is dark before the app script arrives, so index.html asks the device too.
    const release = await holdAppScript(page)
    await page.reload({ waitUntil: 'commit' })
    await expectMode(page, 'dark')
    release()
    await expectChosen(page, 'System')
  })

  test('THM-1 Light and Dark do not follow the device', async ({ page }) => {
    await page.goto('/')
    await pickTheme(page, 'Dark')
    await page.emulateMedia({ colorScheme: 'light' })
    await expectMode(page, 'dark')
    await pickTheme(page, 'Light')
    await page.emulateMedia({ colorScheme: 'dark' })
    await expectMode(page, 'light')
  })
})

test('THM-2 and THM-3 the menu turns the app dark, the choice survives a reload and a data reset, and it can be turned back', async ({
  page,
  request,
}) => {
  await page.goto('/')
  await pickTheme(page, 'Dark')
  await expectMode(page, 'dark')
  await expect(body(page)).toHaveCSS('background-color', DARK.page)

  // Dark before the app script arrives, so index.html reads what the menu saved.
  const release = await holdAppScript(page)
  await page.reload({ waitUntil: 'commit' })
  await expectMode(page, 'dark')
  release()
  await expectChosen(page, 'Dark')

  // The choice is not part of the data.
  expect((await request.post('/api/test/reset')).ok()).toBeTruthy()
  await page.reload()
  await expectMode(page, 'dark')
  await expect(body(page)).toHaveCSS('background-color', DARK.page)

  await pickTheme(page, 'Light')
  await expectMode(page, 'light')
  await page.reload()
  await expectMode(page, 'light')
  await expectChosen(page, 'Light')
})

test('THM-2 the menu is on all eight screens and the not-found page', async ({ page, request }) => {
  const firstId = async (path: string) => (await getJson<{ id: number }[]>(request, path))[0].id
  const paths = [
    '/',
    '/organizations',
    '/contacts',
    '/deals',
    '/pipeline',
    `/organizations/${await firstId('/organizations')}`,
    `/contacts/${await firstId('/contacts')}`,
    `/deals/${await firstId('/deals')}`,
    '/no-such-page',
  ]
  for (const path of paths) {
    await page.goto(path)
    await expect(page.getByRole('heading', { level: 1 }), path).toBeVisible()
    await expect(accountButton(page), path).toBeInViewport()
  }
})

test.describe('on a short screen, so the table scrolls', () => {
  test.use({ viewport: { width: 1280, height: 720 } })

  test('THM-2 switching keeps the address, the search, the sort and the scroll position, without a reload', async ({ page }) => {
    await page.goto('/contacts')
    const search = page.getByRole('searchbox', { name: 'Search contacts' })
    await search.fill('a')
    await page.getByRole('button', { name: 'Organization', exact: true }).click()
    const sorted = page.getByRole('columnheader', { name: 'Organization' })
    await expect(sorted).toHaveAttribute('aria-sort', 'ascending')
    // The button scrolls away with the top bar. 16 px is as far as it stays wholly in view.
    await page.evaluate(() => {
      window.scrollTo(0, 16)
      Object.assign(window, { notReloaded: true })
    })
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(16)
    const address = page.url()
    const rows = await page.locator('tbody tr').allInnerTexts()

    await pickTheme(page, 'Dark')
    await expectMode(page, 'dark')

    expect(page.url()).toBe(address)
    await expect(search).toHaveValue('a')
    await expect(sorted).toHaveAttribute('aria-sort', 'ascending')
    expect(await page.locator('tbody tr').allInnerTexts()).toEqual(rows)
    expect(await page.evaluate(() => window.scrollY)).toBe(16)
    expect(await page.evaluate(() => 'notReloaded' in window)).toBe(true)
  })

  test('THM-2 switching on the pipeline keeps how far it is scrolled sideways', async ({ page }) => {
    await page.goto('/pipeline')
    await expect(page.locator('[data-deal]').first()).toBeVisible()
    await page.evaluate(() => window.scrollTo(300, 0))
    await expect.poll(() => page.evaluate(() => window.scrollX)).toBe(300)

    await pickTheme(page, 'Dark')

    await expectMode(page, 'dark')
    expect(await page.evaluate(() => window.scrollX)).toBe(300)
  })
})

test('THM-3 a saved dark page is dark before the app script runs', async ({ page }) => {
  await chooseDark(page)
  const release = await holdAppScript(page)
  await page.goto('/', { waitUntil: 'commit' })
  await expectMode(page, 'dark')
  await expect(page.locator('#root')).toBeEmpty()

  release()
  await expectChosen(page, 'Dark')
  await expect(body(page)).toHaveCSS('background-color', DARK.page)
})

test('THM-4 charts and the Negotiation bar take the dark colors', async ({ page }) => {
  await chooseDark(page)
  await page.goto('/')
  const line = page.getByTestId('revenue-line')
  await expect(line).toBeVisible()
  await expect(line.locator('.recharts-cartesian-grid-horizontal line').first()).toHaveCSS('stroke', DARK.divider)
  await expect(line.locator('.recharts-cartesian-axis-tick-value').first()).toHaveCSS('fill', DARK.muted)
  await expect(line.locator('.recharts-area-area')).toHaveCSS('fill', 'rgb(6, 50, 63)')
  await expect(line.locator('[data-point]').first()).toHaveCSS('stroke', DARK.panel)
  await expect(line.locator('text', { hasText: 'USD' }).first()).toHaveCSS('fill', DARK.ink)
  const bars = page.getByTestId('deals-bar')
  await expect(bars.locator('.recharts-bar-rectangle path').first()).toHaveCSS('fill', 'rgb(6, 214, 160)')
  await expect(bars.locator('.recharts-label-list text').first()).toHaveCSS('fill', DARK.ink)
  // The chart library draws a box behind a hovered bar, with a pale edge of its own unless it is told otherwise.
  await bars.locator('.recharts-bar-rectangle').first().hover()
  await expect(bars.locator('.recharts-tooltip-cursor')).toHaveCSS('stroke', DARK.divider)

  const segment = page.getByRole('listitem', { name: /^Negotiation:/ })
  await expect(segment.locator('i')).toHaveCSS('background-color', DARK.ink)
  const funnelRow = page.getByRole('list', { name: 'Sales funnel' }).getByRole('listitem').filter({ hasText: 'Negotiation' })
  await expect(funnelRow.locator(':scope > div').last()).toHaveCSS('background-color', DARK.ink)
})

test('THM-4 the Negotiation column header takes the dark colors', async ({ page }) => {
  await chooseDark(page)
  await page.goto('/pipeline')
  const header = page.locator('section[data-stage="negotiation"] header')
  await expect(header).toHaveCSS('background-color', DARK.ink)
  await expect(header).toHaveCSS('color', DARK.midnight)
  await expect(header.locator('span')).toHaveCSS('background-color', 'rgba(255, 255, 255, 0.4)')
})

test('THM-4 dialogs, date fields, toasts and tooltips take the dark colors', async ({ page }) => {
  await chooseDark(page)
  await page.goto('/deals')
  await page.getByRole('button', { name: 'Add deal' }).click()
  const dialog = page.getByRole('dialog', { name: 'Add deal' })
  await expect(dialog).toHaveCSS('background-color', DARK.panel)
  await expect(dialog).toHaveCSS('color', DARK.ink)
  await expect(page.locator('body > div.inset-0')).toHaveCSS('background-color', 'rgba(7, 59, 76, 0.7)')
  const date = dialog.getByLabel('Close date')
  await expect(date).toHaveCSS('color-scheme', 'dark')
  await expect(date).toHaveCSS('background-color', DARK.panel)
  await expect(date).toHaveCSS('color', DARK.ink)
  await page.keyboard.press('Escape')

  await page.goto('/organizations')
  await page.getByRole('button', { name: 'Add organization' }).first().click()
  const form = page.getByRole('dialog', { name: 'Add organization' })
  await form.getByLabel('Name').fill('Night Shift Ltd')
  await form.getByRole('button', { name: 'Save' }).click()
  const toast = page.getByRole('region', { name: /Notifications/ }).getByRole('listitem')
  await expect(toast).toHaveCSS('background-color', DARK.midnight)
  await expect(toast).toHaveCSS('color', DARK.ink)

  await page.getByRole('button', { name: /^Edit / }).first().hover()
  const tooltip = page.locator('[data-radix-popper-content-wrapper] > div')
  await expect(tooltip).toHaveCSS('background-color', DARK.midnight)
  await expect(tooltip).toHaveCSS('color', DARK.ink)

  await page.goto('/')
  await page.getByTestId('revenue-line').locator('[data-point]').first().hover()
  const chartTooltip = page.getByTestId('revenue-line').locator('.recharts-tooltip-wrapper > div')
  await expect(chartTooltip).toHaveCSS('background-color', DARK.midnight)
  await expect(chartTooltip).toHaveCSS('color', DARK.ink)
})

test.describe('with no fades, so colors are read at once', () => {
  test.use({ reducedMotion: 'reduce' })

  test('THM-4 text on the bright tiles, buttons and column headers stays the same as in light mode', async ({ page }) => {
    /** Reads the fills in light mode, switches, and expects the same in dark mode. */
    async function unchanged(path: string, targets: () => ReturnType<typeof page.locator>[]) {
      await page.goto(path)
      await expect(page.getByRole('status')).toHaveCount(0)
      const light = await looks(targets())
      await pickTheme(page, 'Dark')
      await expectMode(page, 'dark')
      await expect.poll(() => looks(targets()), path).toEqual(light)
      await pickTheme(page, 'Light')
    }
    const current = () => page.getByRole('navigation', { name: 'Sections' }).locator('[aria-current="page"]')

    await unchanged('/', () => [
      page.getByRole('region', { name: 'Open pipeline', exact: true }),
      page.getByRole('region', { name: 'Expected revenue' }),
      page.getByRole('region', { name: /^Won, last/ }),
      current(),
    ])
    await unchanged('/pipeline', () => [
      ...['new', 'qualified', 'proposal', 'won', 'lost'].map((stage) => page.locator(`section[data-stage="${stage}"] header`)),
      page.getByRole('group', { name: 'Open value' }),
      page.getByRole('group', { name: 'Expected revenue' }),
      page.getByRole('button', { name: 'Add deal', exact: true }),
      current(),
    ])
  })

  test('THM-4 text on the danger button stays the same as in light mode', async ({ page }) => {
    const danger = async () => {
      await page.getByRole('button', { name: /^Delete / }).first().click()
      const button = page.getByRole('dialog').getByRole('button', { name: 'Delete', exact: true })
      await expect(button).toBeEnabled()
      const [look] = await looks([button])
      await page.keyboard.press('Escape')
      await expect(page.getByRole('dialog')).toBeHidden()
      return look
    }
    await page.goto('/organizations')
    const light = await danger()
    await pickTheme(page, 'Dark')
    await expectMode(page, 'dark')
    expect(await danger()).toBe(light)
  })
})

test('THM-4 the account menu and the search results stand out from the panels, on the raised color', async ({ page }) => {
  await chooseDark(page)
  await page.goto('/')
  const raised = 'rgb(10, 52, 66)'
  await accountButton(page).click()
  await expect(page.getByRole('menu')).toHaveCSS('background-color', raised)
  await page.keyboard.press('Escape')

  await page.getByRole('combobox').fill('a')
  await expect(page.getByRole('listbox')).toHaveCSS('background-color', raised)
})
