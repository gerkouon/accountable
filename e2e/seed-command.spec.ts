import { execFileSync } from 'node:child_process'
import { existsSync, rmSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { join } from 'node:path'
import { expect, test } from './fixtures'
import { getJson } from './helpers/api'

type Organization = { id: number; name: string }

const repoRoot = join(__dirname, '..')
const databasePath = join(repoRoot, 'e2e', '.tmp', 'e2e.db')
const backupPath = join(repoRoot, 'e2e', '.tmp', 'e2e.backup.db')

/** Runs `npm run seed`'s command against the same test database the running server uses. */
function runSeed(): string {
  return execFileSync('uv', ['run', 'python', '-m', 'app.seed', '--yes'], {
    cwd: repoRoot,
    encoding: 'utf8',
    env: {
      ...process.env,
      ACCOUNTABLE_DB: 'e2e/.tmp/e2e.db',
      ACCOUNTABLE_TEST_MODE: '1',
      ACCOUNTABLE_TODAY: '2026-06-15',
    },
  })
}

test('RUN-4 the seed command puts the sample data back while the app is running, and backs up the changed data', async ({ page, request }) => {
  rmSync(backupPath, { force: true })
  const original = await getJson<Organization[]>(request, '/organizations')
  expect(original).toHaveLength(24)

  // Change the data through the app: rename one organization and delete another, with its contacts and deals.
  await page.goto('/organizations')
  await page.getByRole('button', { name: 'Edit Atlas Precision Parts' }).click()
  const edit = page.getByRole('dialog', { name: 'Edit Atlas Precision Parts' })
  await edit.getByLabel('Name').fill('Renamed by the test')
  await edit.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByRole('link', { name: 'Renamed by the test' })).toBeVisible()

  await page.getByRole('button', { name: 'Delete Harbour Logistics' }).click()
  await page.getByRole('dialog', { name: 'Delete Harbour Logistics?' }).getByRole('button', { name: 'Delete' }).click()
  await expect(page.getByText('23 organizations', { exact: true })).toBeVisible()

  const output = runSeed()
  expect(output).toContain('24 organizations')
  expect(output).toContain('Backed up the current data to')

  // The running app has the sample data back after a reload, with no restart.
  await page.reload()
  await expect(page.getByText('24 organizations', { exact: true })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Atlas Precision Parts' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Harbour Logistics' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Renamed by the test' })).toHaveCount(0)
  const restored = await getJson<Organization[]>(request, '/organizations')
  expect(restored.map((organization) => organization.name).sort()).toEqual(original.map((organization) => organization.name).sort())

  // The backup holds the data as it was before the command: the new name, and no Harbour Logistics.
  expect(existsSync(databasePath)).toBe(true)
  expect(existsSync(backupPath)).toBe(true)
  const backup = new DatabaseSync(backupPath, { readOnly: true })
  try {
    const rows = backup.prepare('select name from organizations order by name').all() as { name: string }[]
    const backedUp = rows.map((row) => row.name)
    expect(backedUp).toHaveLength(23)
    expect(backedUp).toContain('Renamed by the test')
    expect(backedUp).not.toContain('Harbour Logistics')
    expect(backedUp).not.toContain('Atlas Precision Parts')
  } finally {
    backup.close()
  }
})
