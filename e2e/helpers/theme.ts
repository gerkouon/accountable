import { expect, type Locator, type Page } from '@playwright/test'

export const ACCOUNT_MENU = 'Account menu for Sam Lee, SL'

export type ThemeName = 'Light' | 'Dark' | 'System'

export const accountButton = (page: Page) => page.getByRole('button', { name: ACCOUNT_MENU })

export const themeItem = (page: Page, name: ThemeName) => page.getByRole('menuitemradio', { name })

/** Chooses a theme in the menu under the initials, as a person does. The menu closes. */
export async function pickTheme(page: Page, name: ThemeName) {
  await accountButton(page).click()
  await themeItem(page, name).click()
  await expect(page.getByRole('menu')).toHaveCount(0)
}

/** The menu shows which theme is chosen. It is closed again afterwards. */
export async function expectChosen(page: Page, name: ThemeName) {
  await accountButton(page).click()
  await expect(themeItem(page, name)).toBeChecked()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('menu')).toHaveCount(0)
}

/** The dark values a test reads back off the screen (spec 2.6), as the browser reports them. */
export const DARK = {
  page: 'rgb(4, 35, 46)',
  panel: 'rgb(0, 0, 0)',
  ink: 'rgb(205, 216, 219)', // Sea Mist
  midnight: 'rgb(7, 59, 76)',
  muted: 'rgb(143, 173, 183)',
  divider: 'rgb(7, 59, 76)',
}

/** Makes every page this test opens start in dark mode, as it does for someone who chose it before. */
export async function chooseDark(page: Page) {
  await page.addInitScript(() => localStorage.setItem('accountable.theme', 'dark'))
}

export async function expectMode(page: Page, mode: 'light' | 'dark') {
  await expect(page.locator('html')).toHaveAttribute('data-theme', mode)
  await expect(page.locator('html')).toHaveCSS('color-scheme', mode)
}

/**
 * Keeps the app's own script from arriving, so only what index.html does has happened. Call the answer to let it through.
 */
export async function holdAppScript(page: Page): Promise<() => void> {
  let release = () => {}
  const held = new Promise<void>((resolve) => (release = resolve))
  await page.route('**/src/main.tsx*', async (route) => {
    await held
    await route.continue()
  })
  return () => release()
}

/** The fill and text color of each element, as painted. */
export function looks(targets: Locator[]): Promise<string[]> {
  return Promise.all(
    targets.map((target) =>
      target.evaluate((node) => `${getComputedStyle(node).backgroundColor} / ${getComputedStyle(node).color}`),
    ),
  )
}
