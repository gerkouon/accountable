import { act, renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useTableView } from './table'

// The router is stood in for, so that a test can say when each redraw arrives.
const router = vi.hoisted(() => ({ params: new URLSearchParams(), setParams: vi.fn() }))
vi.mock('react-router', () => ({ useSearchParams: () => [router.params, router.setParams] }))

const DEFAULTS = { sort: 'name', dir: 'asc' as const }

const lastWritten = () => Object.fromEntries(router.setParams.mock.lastCall![0] as URLSearchParams)

beforeEach(() => {
  router.params = new URLSearchParams()
  router.setParams.mockClear()
})

describe('the table address', () => {
  it('TBL-4 a redraw for an earlier change does not undo a later one', () => {
    const { result, rerender } = renderHook(() => useTableView(DEFAULTS))
    act(() => result.current.setStatus('customer'))
    act(() => result.current.setSort('organization', 'asc'))

    // The redraw for the filter arrives only now, after the sort was chosen.
    router.params = new URLSearchParams('status=customer')
    rerender()
    act(() => result.current.setQuery('sam'))

    expect(lastWritten()).toEqual({ status: 'customer', sort: 'organization', q: 'sam' })
  })

  it('TBL-4 an address changed some other way, such as by Back, is where the next change starts', () => {
    const { result, rerender } = renderHook(() => useTableView(DEFAULTS))
    act(() => result.current.setStatus('customer'))
    act(() => result.current.setSort('organization', 'asc'))

    router.params = new URLSearchParams('status=lead')
    rerender()
    act(() => result.current.setQuery('sam'))

    expect(lastWritten()).toEqual({ status: 'lead', q: 'sam' })
  })
})
