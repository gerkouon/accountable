import AxeBuilder from '@axe-core/playwright'
import type { APIRequestContext, Page } from '@playwright/test'
import { expect, test } from './fixtures'
import { getJson } from './helpers/api'
import { card, column, dragCard, idsIn } from './helpers/drag'
import { accountButton, chooseDark, expectMode } from './helpers/theme'

type Record = { id: number; name: string; stage?: string }

/** The eight screens: the dashboard, the three tables, the pipeline, and a page for one organization, contact and deal. */
async function screens(request: APIRequestContext) {
  const [organizations, contacts, deals] = await Promise.all([
    getJson<Record[]>(request, '/organizations'),
    getJson<Record[]>(request, '/contacts'),
    getJson<Record[]>(request, '/deals'),
  ])
  return [
    { name: 'Dashboard', path: '/', ready: 'revenue-line' },
    { name: 'Organizations', path: '/organizations', ready: 'table' },
    { name: 'Contacts', path: '/contacts', ready: 'table' },
    { name: 'Deals', path: '/deals', ready: 'table' },
    { name: 'Pipeline', path: '/pipeline', ready: 'cards' },
    { name: 'Organization page', path: `/organizations/${organizations[0].id}`, ready: 'heading' },
    { name: 'Contact page', path: `/contacts/${contacts[0].id}`, ready: 'heading' },
    { name: 'Deal page', path: `/deals/${deals[0].id}`, ready: 'heading' },
  ]
}

/** Waits for the screen's own content, so a scan or a walk never runs over a loading skeleton. */
async function open(page: Page, screen: { path: string; ready: string }) {
  await page.goto(screen.path)
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  if (screen.ready === 'table') await expect(page.locator('tbody tr').first()).toBeVisible()
  if (screen.ready === 'cards') await expect(page.locator('[data-deal]').first()).toBeVisible()
  if (screen.ready === 'revenue-line') await expect(page.getByTestId('revenue-line')).toBeVisible()
  await expect(page.getByRole('status')).toHaveCount(0)
}

const SCREEN_NAMES = ['Dashboard', 'Organizations', 'Contacts', 'Deals', 'Pipeline', 'Organization page', 'Contact page', 'Deal page']

/** Fails on any serious or critical problem that axe finds on the page as it is now. */
async function scan(page: Page, name: string) {
  const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
  const serious = result.violations.filter((violation) => violation.impact === 'serious' || violation.impact === 'critical')
  const report = serious.map((violation) => `${violation.id} (${violation.impact}): ${violation.help}\n${violation.nodes.slice(0, 4).map((node) => `    ${node.target.join(' ')}  ${node.failureSummary?.split('\n')[1] ?? ''}`).join('\n')}`)
  expect(report, 'Serious or critical accessibility problems').toEqual([])
  // Everything that is less than serious is still listed in the run, so it can be read.
  if (result.violations.length) console.log(`${name}: minor issues:`, result.violations.map((violation) => `${violation.id} (${violation.impact})`).join(', '))
}

for (const name of SCREEN_NAMES) {
  for (const mode of ['light', 'dark'] as const) {
    test(`QUA-3 the accessibility scan finds no serious or critical problem on the ${name} screen in ${mode} mode`, async ({ page, request }) => {
      if (mode === 'dark') await chooseDark(page)
      const screen = (await screens(request)).find((item) => item.name === name)!
      await open(page, screen)
      await expectMode(page, mode)
      await scan(page, `${name} (${mode})`)
    })
  }

  test(`QUA-2 the keyboard reaches every control on the ${name} screen, and each one shows a focus ring`, async ({ page, request }) => {
    const screen = (await screens(request)).find((item) => item.name === name)!
    await open(page, screen)

    // After each Tab press, the element that has focus once things settle is recorded, with whether it shows a ring. Looking only at the
    // end avoids counting a group that hands focus straight on to one of its buttons.
    type Walk = { seen: Set<Element>; bare: string[]; record: () => void; tabbable: () => HTMLElement[] }
    await page.evaluate(() => {
      const ringOf = (node: Element) => {
        const style = getComputedStyle(node)
        return (style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) >= 2) || style.boxShadow !== 'none'
      }
      const nameOf = (node: Element) => `${node.tagName.toLowerCase()} "${(node.getAttribute('aria-label') ?? node.textContent ?? '').trim().slice(0, 40)}"`
      const seen = new Set<Element>()
      const bare: string[] = []
      const record = () => {
        const node = document.activeElement
        if (!node || node === document.body) return
        seen.add(node)
        // A check box is drawn by its neighbour, so the ring is on the element beside the hidden input.
        const drawn = node instanceof HTMLInputElement && getComputedStyle(node).opacity === '0' ? node.nextElementSibling : null
        if (!ringOf(node) && !(drawn && ringOf(drawn))) bare.push(nameOf(node))
      }
      // Every control the Tab key should stop at. A group of toggle buttons has a frame that takes focus and hands it to the chosen
      // button, so the frame is left out and the button counts.
      const tabbable = () =>
        [...document.querySelectorAll<HTMLElement>('a[href], button, input, select, textarea, summary, [tabindex]')].filter(
          (node) =>
            node.tabIndex >= 0 &&
            !(node as HTMLButtonElement).disabled &&
            (node as HTMLInputElement).type !== 'hidden' &&
            !node.closest('[inert], [aria-hidden="true"]') &&
            !node.querySelector('[data-radix-collection-item]') &&
            node.getClientRects().length > 0 &&
            getComputedStyle(node).visibility !== 'hidden',
        )
      ;(window as unknown as { __walk: Walk & { nameOf: typeof nameOf } }).__walk = { seen, bare, record, tabbable, nameOf }
    })

    const total = await page.evaluate(() => (window as unknown as { __walk: Walk }).__walk.tabbable().length)
    expect(total, 'The screen has controls to reach').toBeGreaterThan(3)
    for (let press = 0; press < total + 10; press++) {
      await page.keyboard.press('Tab')
      await page.evaluate(() => (window as unknown as { __walk: Walk }).__walk.record())
    }

    const walk = await page.evaluate(() => {
      const state = (window as unknown as { __walk: Walk & { nameOf: (node: Element) => string } }).__walk
      return { reached: state.seen.size, missed: state.tabbable().filter((node) => !state.seen.has(node)).map(state.nameOf), bare: [...new Set(state.bare)] }
    })
    expect(walk.missed, 'Controls the Tab key never reached').toEqual([])
    expect(walk.bare, 'Controls that showed no focus ring').toEqual([])
    expect(walk.reached).toBeGreaterThanOrEqual(total)
  })
}

test.describe('in dark mode, what the screens above do not show', () => {
  // Nothing is caught half faded or half slid in.
  test.use({ reducedMotion: 'reduce' })
  test.beforeEach(async ({ page }) => chooseDark(page))

  test('QUA-3 the accessibility scan passes with a form dialog open and its errors showing', async ({ page }) => {
    await page.goto('/deals')
    await page.getByRole('button', { name: 'Add deal' }).click()
    const dialog = page.getByRole('dialog', { name: 'Add deal' })
    await dialog.getByRole('button', { name: 'Save' }).click()
    await expect(dialog.getByRole('alert').first()).toBeVisible()
    await scan(page, 'Form dialog')
  })

  test('QUA-3 the accessibility scan passes with a delete dialog open', async ({ page }) => {
    await page.goto('/organizations')
    await page.getByRole('button', { name: /^Delete / }).first().click()
    await expect(page.getByRole('dialog').getByRole('button', { name: 'Delete', exact: true })).toBeEnabled()
    await scan(page, 'Delete dialog')
  })

  test('QUA-3 the accessibility scan passes with a toast showing', async ({ page }) => {
    await page.goto('/organizations')
    await page.getByRole('button', { name: 'Add organization' }).first().click()
    const dialog = page.getByRole('dialog', { name: 'Add organization' })
    await dialog.getByLabel('Name').fill('Night Shift Ltd')
    await dialog.getByRole('button', { name: 'Save' }).click()
    await expect(dialog).toBeHidden()
    await expect(page.getByRole('region', { name: /Notifications/ }).getByText('Organization added.')).toBeVisible()
    await scan(page, 'Toast')
  })

  test('QUA-3 the accessibility scan passes on an empty state', async ({ page }) => {
    await page.route('**/api/organizations', (route) => route.fulfill({ json: [] }))
    await page.goto('/organizations')
    await expect(page.getByText('No organizations yet', { exact: true })).toBeVisible()
    await scan(page, 'Empty state')
  })

  test('QUA-3 the accessibility scan passes on the not-found page', async ({ page }) => {
    await page.goto('/no-such-page')
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    await scan(page, 'Not found')
  })
})

for (const mode of ['light', 'dark'] as const) {
  test.describe(`what else sign-in and search add, in ${mode} mode`, () => {
    test.use({ reducedMotion: 'reduce' })
    test.beforeEach(async ({ page }) => {
      if (mode === 'dark') await chooseDark(page)
    })

    test(`QUA-3 the accessibility scan passes with search results showing, in ${mode} mode`, async ({ page }) => {
      await page.goto('/')
      await expect(page.getByTestId('revenue-line')).toBeVisible()
      await page.getByRole('combobox').fill('a')
      await expect(page.getByRole('option').first()).toBeVisible()
      await page.keyboard.press('ArrowDown')
      await expectMode(page, mode)
      await scan(page, `Search results (${mode})`)
    })

    test(`QUA-3 the accessibility scan passes with the account menu open, in ${mode} mode`, async ({ page }) => {
      await page.goto('/')
      await expect(page.getByTestId('revenue-line')).toBeVisible()
      await accountButton(page).click()
      await expect(page.getByRole('menu')).toContainText('sam.lee@example.com')
      await expectMode(page, mode)
      await scan(page, `Account menu (${mode})`)
    })

    test.describe('signed out', () => {
      test.use({ signedIn: false })

      test(`QUA-2 and QUA-3 the sign-in screen passes the scan with its messages, and works by keyboard, in ${mode} mode`, async ({ page }) => {
        await page.goto('/')
        await page.getByRole('button', { name: 'Sign in' }).click()
        await expect(page.getByText('Enter your password.')).toBeVisible()
        await expectMode(page, mode)
        await scan(page, `Sign-in screen (${mode})`)

        await page.getByLabel('Email').focus()
        await page.keyboard.type('sam.lee@example.com')
        await page.keyboard.press('Tab')
        await expect(page.getByLabel('Password')).toBeFocused()
        await page.keyboard.type('sam-test-password')
        await page.keyboard.press('Enter')
        await expect(page.getByRole('heading', { level: 1, name: 'Dashboard' })).toBeVisible()
      })
    })
  })
}

/** Dialogs: the opener, then what the dialog is called. */
const DIALOGS = [
  { path: '/organizations', opener: 'Add organization', title: 'Add organization' },
  { path: '/contacts', opener: 'Add contact', title: 'Add contact' },
  { path: '/deals', opener: 'Add deal', title: 'Add deal' },
  { path: '/organizations', opener: /^Delete /, title: /^Delete / },
]

for (const dialog of DIALOGS) {
  test(`QUA-2 the ${dialog.title} dialog holds focus while it is open, and Escape closes it and returns focus`, async ({ page }) => {
    await page.goto(dialog.path)
    await expect(page.locator('tbody tr').first()).toBeVisible()
    const opener = page.getByRole('button', { name: dialog.opener }).first()
    await opener.focus()
    await page.keyboard.press('Enter')
    const open = page.getByRole('dialog', { name: dialog.title })
    await expect(open).toBeVisible()

    const inside = () => page.evaluate(() => !!document.activeElement?.closest('[role="dialog"]'))
    await expect.poll(inside, 'Focus moves into the dialog').toBe(true)
    for (let press = 0; press < 40; press++) {
      await page.keyboard.press('Tab')
      expect(await inside(), `Tab ${press + 1} stays in the dialog`).toBe(true)
    }
    for (let press = 0; press < 12; press++) {
      await page.keyboard.press('Shift+Tab')
      expect(await inside(), `Shift+Tab ${press + 1} stays in the dialog`).toBe(true)
    }

    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toBeHidden()
    await expect(opener).toBeFocused()
  })
}

test('QUA-2 the Log activity dialog holds focus and Escape closes it', async ({ page, request }) => {
  const deals = await getJson<Record[]>(request, '/deals')
  await page.goto(`/deals/${deals[0].id}`)
  await expect(page.getByRole('heading', { level: 1, name: deals[0].name })).toBeVisible()
  const opener = page.getByRole('button', { name: 'Log activity' })
  await opener.focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('dialog', { name: 'Log activity' })).toBeVisible()
  for (let press = 0; press < 30; press++) {
    await page.keyboard.press('Tab')
    expect(await page.evaluate(() => !!document.activeElement?.closest('[role="dialog"]')), `Tab ${press + 1}`).toBe(true)
  }
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toBeHidden()
  await expect(opener).toBeFocused()
})

test('QUA-2 every field in the forms has a label', async ({ page }) => {
  for (const [path, opener] of [['/organizations', 'Add organization'], ['/contacts', 'Add contact'], ['/deals', 'Add deal']]) {
    await page.goto(path)
    await page.getByRole('button', { name: opener }).first().click()
    const dialog = page.getByRole('dialog', { name: opener })
    await expect(dialog).toBeVisible()
    const unlabelled = await dialog.locator('input:not([type=hidden]), select, textarea').evaluateAll((fields) =>
      fields.filter((field) => !(field as HTMLInputElement).labels?.length && !field.getAttribute('aria-label') && !field.getAttribute('aria-labelledby')).map((field) => field.outerHTML.slice(0, 80)),
    )
    expect(unlabelled, `${opener}: fields with no label`).toEqual([])
    await page.keyboard.press('Escape')
  }
})

test.describe('with the reduced-motion setting on', () => {
  test.use({ reducedMotion: 'reduce', viewport: { width: 1920, height: 1080 } })

  test('QUA-4 transitions and animations are off, and a card can still be dropped', async ({ page, request }) => {
    await page.goto('/organizations')
    await expect(page.locator('tbody tr').first()).toBeVisible()
    const add = page.getByRole('button', { name: 'Add organization' }).first()
    const seconds = (value: string) => parseFloat(value.split(',')[0])
    expect(seconds(await add.evaluate((node) => getComputedStyle(node).transitionDuration)), 'Buttons do not fade').toBeLessThanOrEqual(0.001)
    await expect(page.getByRole('navigation', { name: 'Sections' }).getByRole('link').first()).toBeVisible()
    expect(seconds(await page.getByRole('navigation', { name: 'Sections' }).getByRole('link').first().evaluate((node) => getComputedStyle(node).transitionDuration))).toBeLessThanOrEqual(0.001)

    // A toast does not slide in: its animation is as short as a transition can be.
    await add.click()
    const dialog = page.getByRole('dialog', { name: 'Add organization' })
    await dialog.getByLabel('Name').fill('Quiet Motion Ltd')
    await dialog.getByRole('button', { name: 'Save' }).click()
    const toast = page.getByRole('region', { name: /Notifications/ }).getByText('Organization added.')
    await expect(toast).toBeVisible()
    expect(seconds(await toast.evaluate((node) => getComputedStyle(node.closest('li')!).animationDuration))).toBeLessThanOrEqual(0.001)

    // The drag library finishes a drop by waiting for a transition to end. With transitions off it must not wait forever.
    const deals = await getJson<{ id: number; stage: string }[]>(request, '/deals')
    const moved = deals.filter((deal) => deal.stage === 'negotiation')[0]
    await page.goto('/pipeline')
    await expect(card(page, moved.id)).toBeVisible()
    await dragCard(page, moved.id, { stage: 'won', index: 0 })
    expect((await idsIn(page, 'won'))[0]).toBe(moved.id)
    await expect(column(page, 'won').locator(`[data-deal="${moved.id}"]`)).toBeVisible()
    await expect.poll(async () => (await getJson<{ stage: string }>(request, `/deals/${moved.id}`)).stage).toBe('won')
  })
})

test('QUA-4 without that setting the same button fades and a toast slides in, so the rule above is what turns them off', async ({ page }) => {
  await page.goto('/organizations')
  await expect(page.locator('tbody tr').first()).toBeVisible()
  const add = page.getByRole('button', { name: 'Add organization' }).first()
  expect(parseFloat(await add.evaluate((node) => getComputedStyle(node).transitionDuration))).toBeGreaterThan(0.05)
  await add.click()
  const dialog = page.getByRole('dialog', { name: 'Add organization' })
  await dialog.getByLabel('Name').fill('Lively Motion Ltd')
  await dialog.getByRole('button', { name: 'Save' }).click()
  const toast = page.getByRole('region', { name: /Notifications/ }).getByText('Organization added.')
  await expect(toast).toBeVisible()
  expect(parseFloat(await toast.evaluate((node) => getComputedStyle(node.closest('li')!).animationDuration))).toBeGreaterThan(0.05)
})
