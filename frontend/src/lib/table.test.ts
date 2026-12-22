import { act, renderHook } from '@testing-library/react'
import { createElement, type ReactNode } from 'react'
import { MemoryRouter, useLocation, useNavigate } from 'react-router'
import { describe, expect, it } from 'vitest'
import {
  compareValues,
  matchesSearch,
  orderRank,
  readView,
  searchRows,
  sortKey,
  useTableView,
  writeView,
} from './table'

describe('lib/table: search', () => {
  it('TBL-2 ignores case', () => {
    expect(matchesSearch('Harbour Logistics', 'harbour')).toBe(true)
    expect(matchesSearch('harbour logistics', 'LOGISTICS')).toBe(true)
  })

  it('TBL-2 needs every word, in any order', () => {
    expect(matchesSearch('Fleet tracking Harbour Logistics', 'harbour fleet')).toBe(true)
    expect(matchesSearch('Fleet tracking Harbour Logistics', 'harbour office')).toBe(false)
  })

  it('TBL-2 treats an empty search as everything', () => {
    expect(matchesSearch('anything', '')).toBe(true)
    expect(matchesSearch('anything', '   ')).toBe(true)
  })

  it('TBL-2 sees joined names, such as a deal with its organization and contact', () => {
    const deals = [
      { name: 'Fleet tracking', organization: 'Harbour Logistics', contact: 'Sam Lee' },
      { name: 'Office fit-out', organization: 'Harbour Logistics', contact: 'Priya Nair' },
      { name: 'Roof repair', organization: 'Bluegate Construction', contact: 'Ana Silva' },
    ]
    const textOf = (deal: (typeof deals)[number]) => `${deal.name} ${deal.organization} ${deal.contact}`
    expect(searchRows(deals, 'harbour', textOf)).toHaveLength(2)
    expect(searchRows(deals, 'harbour sam', textOf).map((deal) => deal.name)).toEqual(['Fleet tracking'])
    expect(searchRows(deals, 'nothing like this', textOf)).toEqual([])
    expect(searchRows(deals, '', textOf)).toBe(deals)
  })
})

describe('lib/table: sort values', () => {
  it('TBL-3 compares numbers as numbers, so 9 comes before 10', () => {
    expect(compareValues(9, 10)).toBeLessThan(0)
    expect(compareValues(10, 9)).toBeGreaterThan(0)
    expect(compareValues(5, 5)).toBe(0)
  })

  it('TBL-3 compares dates written as YYYY-MM-DD', () => {
    expect(compareValues('2026-01-31', '2026-02-01')).toBeLessThan(0)
    expect(compareValues('2027-01-01', '2026-12-31')).toBeGreaterThan(0)
  })

  it('TBL-3 compares text without regard to case', () => {
    expect(compareValues('apple', 'Banana')).toBeLessThan(0)
    expect(compareValues('Zebra', 'apple')).toBeGreaterThan(0)
    expect(compareValues('Same', 'same')).toBe(0)
  })

  it('TBL-3 treats empty values as missing, so the table can put them last', () => {
    expect(sortKey(null)).toBeUndefined()
    expect(sortKey(undefined)).toBeUndefined()
    expect(sortKey('')).toBeUndefined()
    expect(sortKey('   ')).toBeUndefined()
    expect(sortKey(Number.NaN)).toBeUndefined()
    expect(sortKey(0)).toBe(0)
    expect(sortKey('x')).toBe('x')
  })

  it('TBL-3 ranks stages and statuses in their own order, not alphabetically', () => {
    const stage = orderRank(['new', 'qualified', 'proposal', 'negotiation', 'won', 'lost'])
    const names = ['won', 'new', 'lost', 'proposal', 'qualified', 'negotiation']
    expect([...names].sort((a, b) => stage(a) - stage(b))).toEqual([
      'new',
      'qualified',
      'proposal',
      'negotiation',
      'won',
      'lost',
    ])
    const status = orderRank(['lead', 'qualified', 'customer'])
    expect(status('customer')).toBeGreaterThan(status('lead'))
    expect(status('unknown')).toBe(3)
  })
})

describe('lib/table: state kept in the address', () => {
  const defaults = { sort: 'name', dir: 'asc' } as const

  it('TBL-4 reads the defaults from an empty address', () => {
    expect(readView(new URLSearchParams(''), defaults)).toEqual({ q: '', sort: 'name', dir: 'asc', status: 'all' })
  })

  it('TBL-4 reads search, sort, direction and status', () => {
    const params = new URLSearchParams('q=harbour&sort=value&dir=desc&status=customer')
    expect(readView(params, defaults)).toEqual({ q: 'harbour', sort: 'value', dir: 'desc', status: 'customer' })
  })

  it('TBL-4 ignores a direction that is not asc or desc', () => {
    expect(readView(new URLSearchParams('dir=sideways'), defaults).dir).toBe('asc')
  })

  it('TBL-4 writes only what differs from the default', () => {
    const params = writeView(new URLSearchParams(''), { sort: 'value', dir: 'desc' }, defaults)
    expect(params.toString()).toBe('sort=value&dir=desc')
    const back = writeView(params, { sort: 'name', dir: 'asc' }, defaults)
    expect(back.toString()).toBe('')
  })

  it('TBL-4 keeps the other values when one changes', () => {
    const first = writeView(new URLSearchParams(''), { q: 'sam' }, defaults)
    const second = writeView(first, { sort: 'industry' }, defaults)
    expect(readView(second, defaults)).toMatchObject({ q: 'sam', sort: 'industry', dir: 'asc' })
  })

  it('TBL-4 drops an empty search and a status of all', () => {
    const params = writeView(
      new URLSearchParams('q=sam&status=customer'),
      { q: '  ', status: 'all' },
      { ...defaults, status: 'all' },
    )
    expect(params.toString()).toBe('')
  })

  it('TBL-4 leaves other parameters in the address alone', () => {
    const params = writeView(new URLSearchParams('other=1'), { q: 'a' }, defaults)
    expect(params.get('other')).toBe('1')
  })
})

describe('lib/table: changes made in quick succession', () => {
  const defaults = { sort: 'name', dir: 'asc', status: 'all' } as const
  const wrapper = ({ children }: { children: ReactNode }) =>
    createElement(MemoryRouter, { initialEntries: ['/contacts'] }, children)
  const setup = () => renderHook(() => ({ table: useTableView(defaults), location: useLocation() }), { wrapper })
  const addressView = (search: string) => readView(new URLSearchParams(search), defaults)

  it('TBL-7 a filter and a search made before the page redraws both reach the address', () => {
    const { result } = setup()
    act(() => {
      result.current.table.setStatus('customer')
      result.current.table.setQuery('harbour')
    })
    expect(addressView(result.current.location.search)).toMatchObject({ status: 'customer', q: 'harbour' })
    expect(result.current.table.view).toMatchObject({ status: 'customer', q: 'harbour' })
  })

  it('TBL-7 the same in the other order, and with a sort', () => {
    const { result } = setup()
    act(() => {
      result.current.table.setQuery('harbour')
      result.current.table.setSort('value', 'desc')
      result.current.table.setStatus('lead')
    })
    expect(addressView(result.current.location.search)).toEqual({
      q: 'harbour',
      sort: 'value',
      dir: 'desc',
      status: 'lead',
    })
  })

  it('TBL-4 after Back, the next change starts from the view Back returned to', async () => {
    const { result } = renderHook(
      () => ({ table: useTableView(defaults), location: useLocation(), navigate: useNavigate() }),
      { wrapper },
    )
    act(() => {
      result.current.table.setStatus('customer')
      result.current.table.setSort('value', 'desc')
      result.current.table.setQuery('harbour')
    })

    await act(async () => result.current.navigate(-1))
    expect(result.current.table.view).toEqual({ q: '', sort: 'name', dir: 'asc', status: 'customer' })
    act(() => result.current.table.setQuery('sam'))

    const expected = { q: 'sam', sort: 'name', dir: 'asc', status: 'customer' }
    expect(addressView(result.current.location.search)).toEqual(expected)
    expect(result.current.table.view).toEqual(expected)
  })

  it('TBL-7 a change after the page has redrawn still builds on what the address holds now', () => {
    const { result } = setup()
    act(() => result.current.table.setStatus('customer'))
    act(() => result.current.table.setQuery('sam'))
    expect(addressView(result.current.location.search)).toMatchObject({ status: 'customer', q: 'sam' })
  })
})
