import { renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { useMeta } from './meta'

describe('api/meta', () => {
  it('RUL-8 refuses to guess today’s date where the server’s has not been provided', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    expect(() => renderHook(() => useMeta())).toThrow('useMeta needs a MetaProvider above it')
    vi.restoreAllMocks()
  })
})
