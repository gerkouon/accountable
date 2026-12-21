import { DatabaseSync } from 'node:sqlite'
import { join } from 'node:path'

const databasePath = join(__dirname, '..', '.tmp', 'e2e.db')

/**
 * Counts read straight from the test database file, for the tests that must not trust the endpoint
 * they are checking. The connection is read-only, so a test can't change data through it.
 */
export function readDb<T>(read: (query: <R = Record<string, number>>(sql: string, ...params: (string | number)[]) => R[]) => T): T {
  const db = new DatabaseSync(databasePath, { readOnly: true })
  try {
    return read(<R>(sql: string, ...params: (string | number)[]) => db.prepare(sql).all(...params) as R[])
  } finally {
    db.close()
  }
}

/** What deleting an organization should take with it, worked out from the rows. */
export function expectedOrganizationDelete(organizationId: number) {
  return readDb((query) => {
    const [{ contacts }] = query<{ contacts: number }>('select count(*) as contacts from contacts where organization_id = ?', organizationId)
    const [{ deals }] = query<{ deals: number }>('select count(*) as deals from deals where organization_id = ?', organizationId)
    const [{ activities }] = query<{ activities: number }>(
      `select count(*) as activities from activities
       where contact_id in (select id from contacts where organization_id = ?)
          or deal_id in (select id from deals where organization_id = ?)`,
      organizationId,
      organizationId,
    )
    return { contacts, deals, activities }
  })
}

export function totalRows() {
  return readDb((query) => {
    const count = (table: string) => query<{ n: number }>(`select count(*) as n from ${table}`)[0].n
    return { organizations: count('organizations'), contacts: count('contacts'), deals: count('deals'), activities: count('activities') }
  })
}
