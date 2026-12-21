/**
 * Search, sort values and the address-bar state for the tables (TBL-2 to TBL-4).
 * Everything here is plain functions, so it is tested without a browser.
 */

import { useCallback, useEffect, useMemo, useRef } from 'react'
import { useSearchParams, type NavigateOptions } from 'react-router'

// --- Search ------------------------------------------------------------------------------------

const lower = (text: string) => text.toLocaleLowerCase('en-US')

/** TBL-2: case-insensitive, and every word typed must be found somewhere in the text. */
export function matchesSearch(text: string, query: string): boolean {
  const words = lower(query).split(/\s+/).filter(Boolean)
  if (words.length === 0) return true
  const haystack = lower(text)
  return words.every((word) => haystack.includes(word))
}

/** `textOf` joins everything a row can be found by, such as a contact's name and its organization. */
export function searchRows<T>(rows: T[], query: string, textOf: (row: T) => string): T[] {
  return query.trim() ? rows.filter((row) => matchesSearch(textOf(row), query)) : rows
}

// --- Sorting -----------------------------------------------------------------------------------

export type SortValue = string | number | null | undefined

/** Empty values sort last whichever way the column goes, so they count as missing. */
export function sortKey(value: SortValue): string | number | undefined {
  if (value === null || value === undefined) return undefined
  if (typeof value === 'string') {
    const trimmed = value.trim()
    return trimmed === '' ? undefined : trimmed
  }
  return Number.isNaN(value) ? undefined : value
}

/**
 * Ascending comparison of two real values. Numbers by number, dates (`YYYY-MM-DD`) and text by
 * text without regard to case. The table reverses it for descending order.
 */
export function compareValues(a: string | number, b: string | number): number {
  if (typeof a === 'number' && typeof b === 'number') return a - b
  return String(a).localeCompare(String(b), 'en', { sensitivity: 'base', numeric: true })
}

/** For columns with a fixed order, such as stage and status: the position in that order. */
export function orderRank(order: readonly string[]): (key: string) => number {
  return (key) => {
    const index = order.indexOf(key)
    return index === -1 ? order.length : index
  }
}

// --- State kept in the address -----------------------------------------------------------------

export type SortDir = 'asc' | 'desc'

export type TableView = {
  q: string
  sort: string
  dir: SortDir
  status: string
}

export type TableDefaults = { sort: string; dir: SortDir; status?: string }

/** TBL-4: `q`, `sort`, `dir` and `status`. A missing value means the table's default. */
export function readView(params: URLSearchParams, defaults: TableDefaults): TableView {
  const dir = params.get('dir')
  return {
    q: params.get('q') ?? '',
    sort: params.get('sort') || defaults.sort,
    dir: dir === 'asc' || dir === 'desc' ? dir : defaults.dir,
    status: params.get('status') || defaults.status || 'all',
  }
}

/** The address for a changed view. Values equal to the default are left out, so addresses stay short. */
export function writeView(
  params: URLSearchParams,
  patch: Partial<TableView>,
  defaults: TableDefaults,
): URLSearchParams {
  const next = { ...readView(params, defaults), ...patch }
  const result = new URLSearchParams(params)
  const set = (key: string, value: string, fallback: string) => {
    if (value && value !== fallback) result.set(key, value)
    else result.delete(key)
  }
  set('q', next.q.trim() === '' ? '' : next.q, '')
  set('sort', next.sort, defaults.sort)
  set('dir', next.dir, defaults.dir)
  set('status', next.status, defaults.status || 'all')
  return result
}

/**
 * The view of one table, kept in the address. Typing in the search box replaces the history entry,
 * and sorting or filtering adds one, so Back returns to the previous view and not to a keystroke
 * (plan, call 11).
 */
export function useTableView(defaults: TableDefaults) {
  const [params, setParams] = useSearchParams()
  const { sort: defaultSort, dir: defaultDir, status: defaultStatus } = defaults
  const stable = useMemo<TableDefaults>(
    () => ({ sort: defaultSort, dir: defaultDir, status: defaultStatus }),
    [defaultSort, defaultDir, defaultStatus],
  )
  const view = useMemo(() => readView(params, stable), [params, stable])

  // `setParams(fn)` hands `fn` the address as of the last redraw, not as of the last write. A click on a
  // filter and a keystroke before the redraw would both start from the same old address, and the second
  // would undo the first. So each write starts from the address as last written.
  const latest = useRef(params)
  useEffect(() => {
    latest.current = params
  }, [params])
  const write = useCallback(
    (patch: Partial<TableView>, options?: NavigateOptions) => {
      const next = writeView(latest.current, patch, stable)
      latest.current = next
      setParams(next, options)
    },
    [setParams, stable],
  )

  const setQuery = useCallback((q: string) => write({ q }, { replace: true }), [write])
  const setSort = useCallback((sort: string, dir: SortDir) => write({ sort, dir }), [write])
  const setStatus = useCallback((status: string) => write({ status }), [write])
  return { view, setQuery, setSort, setStatus }
}
