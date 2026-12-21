import { expect, test } from './fixtures'

const SECTIONS = [
  { link: 'Dashboard', heading: 'Dashboard', path: '/' },
  { link: 'Organizations', heading: 'Organizations', path: '/organizations' },
  { link: 'Contacts', heading: 'Contacts', path: '/contacts' },
  { link: 'Deals', heading: 'Deals', path: '/deals' },
  { link: 'Pipeline', heading: 'Pipeline', path: '/pipeline' },
]

test('RUN-1 opening the app lands on the dashboard, titled Dashboard · Accountable', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1, name: 'Dashboard' })).toBeVisible()
  await expect(page).toHaveTitle('Dashboard · Accountable')
  // The date comes from the server's fixed test date.
  await expect(page.getByText('Monday 15 June 2026')).toBeVisible()
})

test('QUA-5 all five sections open from the rail, each with its own page title', async ({ page }) => {
  await page.goto('/')
  const rail = page.getByRole('navigation', { name: 'Sections' })
  for (const section of SECTIONS) {
    await rail.getByRole('link', { name: section.link }).click()
    await expect(page.getByRole('heading', { level: 1, name: section.heading })).toBeVisible()
    await expect(page).toHaveTitle(`${section.heading} · Accountable`)
    await expect(page).toHaveURL(new RegExp(`${section.path === '/' ? '/$' : section.path + '$'}`))
    await expect(rail.getByRole('link', { name: section.link })).toHaveAttribute('aria-current', 'page')
  }
})

test('QUA-6 a page that does not exist says so and links to the dashboard', async ({ page }) => {
  await page.goto('/no-such-page')
  await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible()
  await expect(page).toHaveTitle('Page not found · Accountable')
  await page.getByRole('link', { name: 'Go to the dashboard' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Dashboard' })).toBeVisible()
})

test('concern 8 the fonts come with the app: no request leaves localhost and the brand fonts load', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1, name: 'Dashboard' })).toBeVisible()
  // Fonts download only when text uses them, so ask for each one and wait.
  const loaded = await page.evaluate(async () => {
    const wanted = ['400 14px "Instrument Sans"', '400 21px "Instrument Serif"', '600 14px "JetBrains Mono"']
    const faces = await Promise.all(wanted.map((font) => document.fonts.load(font)))
    return faces.map((list) => list.length > 0 && list.every((face) => face.status === 'loaded'))
  })
  expect(loaded).toEqual([true, true, true])
  // The shared fixture fails the test if anything was requested from another host.
})
