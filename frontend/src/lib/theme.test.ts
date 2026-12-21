import { act, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { THEME_KEY, readTheme, useTheme } from './theme'

const root = document.documentElement

/** Opens the hook as the rail does. `current` is `[mode, toggle]`. */
const open = () => renderHook(() => useTheme()).result

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('theme', () => {
  it('THM-1 with nothing saved the mode is light', () => {
    const theme = open()
    expect(theme.current[0]).toBe('light')
    expect(root).toHaveAttribute('data-theme', 'light')
  })

  it('THM-1 the device’s dark setting is not followed', () => {
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => ({ matches: true, addEventListener() {}, removeEventListener() {} })),
    )
    expect(open().current[0]).toBe('light')
  })

  it('THM-3 a saved dark choice is read and applied, with color-scheme', () => {
    localStorage.setItem(THEME_KEY, 'dark')
    expect(open().current[0]).toBe('dark')
    expect(root).toHaveAttribute('data-theme', 'dark')
    expect(root.style.colorScheme).toBe('dark')
  })

  it('THM-3 switching saves the choice', () => {
    const theme = open()
    act(() => theme.current[1]())
    expect(localStorage.getItem(THEME_KEY)).toBe('dark')
    act(() => theme.current[1]())
    expect(localStorage.getItem(THEME_KEY)).toBe('light')
    expect(root).toHaveAttribute('data-theme', 'light')
  })

  it('THM-1 an unknown saved value gives light', () => {
    localStorage.setItem(THEME_KEY, 'sepia')
    expect(readTheme()).toBe('light')
  })

  it('THM-3 when storage is blocked, the page opens light and the toggle still works', () => {
    const storage = Object.getPrototypeOf(localStorage) as Storage
    const blocked = () => {
      throw new DOMException('Blocked', 'SecurityError')
    }
    const read = vi.spyOn(storage, 'getItem').mockImplementation(blocked)
    const write = vi.spyOn(storage, 'setItem').mockImplementation(blocked)

    const theme = open()
    expect(theme.current[0]).toBe('light')
    act(() => theme.current[1]())
    expect(theme.current[0]).toBe('dark')
    expect(root).toHaveAttribute('data-theme', 'dark')
    expect(read).toHaveBeenCalled()
    expect(write).toHaveBeenCalled()
  })
})
