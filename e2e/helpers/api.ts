import type { APIRequestContext } from '@playwright/test'

/**
 * Reads from `/api` for the tests that work out expected numbers on their own. The numbers are
 * computed in the test from these plain lists, never read back from the endpoint under test.
 */
export async function getJson<T>(request: APIRequestContext, path: string): Promise<T> {
  const response = await request.get(`/api${path}`)
  if (!response.ok()) throw new Error(`GET /api${path} answered ${response.status()}`)
  return (await response.json()) as T
}
