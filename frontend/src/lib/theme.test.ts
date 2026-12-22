import { act, render, renderHook } from '@testing-library/react'
import { createElement } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { FollowTheme, THEME_KEY, readChoice, useTheme } from './theme'

const root = document.documentElement

/** The page following the theme, as at the root of the app, and the choice as the menu has it. */
function open() {
  render(createElement(FollowTheme))
  return renderHook(() => useTheme()).result
}

/** A device whose dark mode setting the test can change. */
function device(startsDark: boolean) {
  const listeners = new Set<() => void>()
  const query = {
    matches: startsDark,
    addEventListener: (_: string, listener: () => void) => listeners.add(listener),
    removeEventListener: (_: string, listener: () => void) => listeners.delete(listener),
  }
  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => query),
  )
  return {
    set(dark: boolean) {
      query.matches = dark
      act(() => listeners.forEach((listener) => listener()))
    },
    listening: () => listeners.size,
  }
}

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('theme', () => {
  it('THM-1 with nothing saved the mode is light, whatever the device is set to', () => {
    const dark = device(true)
    const theme = open()
    expect(theme.current[0]).toBe('light')
    expect(root).toHaveAttribute('data-theme', 'light')
    expect(dark.listening()).toBe(0)
  })

  it('THM-3 a saved dark choice is read and applied, with color-scheme', () => {
    localStorage.setItem(THEME_KEY, 'dark')
    expect(open().current[0]).toBe('dark')
    expect(root).toHaveAttribute('data-theme', 'dark')
    expect(root.style.colorScheme).toBe('dark')
  })

  it('THM-2 and THM-3 a new choice shows at once and is saved', () => {
    const theme = open()
    act(() => theme.current[1]('dark'))
    expect(theme.current[0]).toBe('dark')
    expect(root).toHaveAttribute('data-theme', 'dark')
    expect(localStorage.getItem(THEME_KEY)).toBe('dark')
    act(() => theme.current[1]('light'))
    expect(root).toHaveAttribute('data-theme', 'light')
    expect(localStorage.getItem(THEME_KEY)).toBe('light')
  })

  it('THM-1 System follows the device, also while the app is open', () => {
    const setting = device(true)
    const theme = open()
    act(() => theme.current[1]('system'))
    expect(root).toHaveAttribute('data-theme', 'dark')
    setting.set(false)
    expect(root).toHaveAttribute('data-theme', 'light')
    expect(root.style.colorScheme).toBe('light')
    setting.set(true)
    expect(root).toHaveAttribute('data-theme', 'dark')
  })

  it('THM-1 Light and Dark do not follow the device', () => {
    const setting = device(false)
    const theme = open()
    act(() => theme.current[1]('system'))
    act(() => theme.current[1]('dark'))
    expect(setting.listening()).toBe(0)
    setting.set(false)
    expect(root).toHaveAttribute('data-theme', 'dark')
  })

  it('THM-1 an unknown saved value gives light', () => {
    localStorage.setItem(THEME_KEY, 'sepia')
    expect(readChoice()).toBe('light')
  })

  it('THM-3 when storage is blocked, the page opens light and a choice still works', () => {
    const storage = Object.getPrototypeOf(localStorage) as Storage
    const blocked = () => {
      throw new DOMException('Blocked', 'SecurityError')
    }
    const read = vi.spyOn(storage, 'getItem').mockImplementation(blocked)
    const write = vi.spyOn(storage, 'setItem').mockImplementation(blocked)

    const theme = open()
    expect(theme.current[0]).toBe('light')
    act(() => theme.current[1]('dark'))
    expect(theme.current[0]).toBe('dark')
    expect(root).toHaveAttribute('data-theme', 'dark')
    expect(read).toHaveBeenCalled()
    expect(write).toHaveBeenCalled()
  })
})
