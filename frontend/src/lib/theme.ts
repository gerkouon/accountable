/**
 * Light or dark (THM-1 to THM-3). The choice belongs to this browser, not to the data. The small script in index.html
 * reads and applies it in the same way before the first paint, so the two must stay alike.
 */
import { useLayoutEffect, useState } from 'react'

export type Theme = 'light' | 'dark'

export const THEME_KEY = 'accountable.theme'

/** Light unless dark was saved. The device's own setting is not asked (THM-1). */
export function readTheme(): Theme {
  try {
    return localStorage.getItem(THEME_KEY) === 'dark' ? 'dark' : 'light'
  } catch {
    return 'light'
  }
}

/** The attribute picks the colors in styles/index.css. `color-scheme` covers what the browser draws itself. */
export function applyTheme(theme: Theme) {
  const root = document.documentElement
  root.dataset.theme = theme
  root.style.colorScheme = theme
}

function saveTheme(theme: Theme) {
  try {
    localStorage.setItem(THEME_KEY, theme)
  } catch {
    // Storage is blocked. The choice still works until the page is reloaded.
  }
}

/** The mode in use, and a function that switches to the other one. */
export function useTheme(): [Theme, () => void] {
  const [theme, setTheme] = useState(readTheme)
  useLayoutEffect(() => applyTheme(theme), [theme])
  const toggle = () => {
    const next = theme === 'dark' ? 'light' : 'dark'
    saveTheme(next)
    setTheme(next)
  }
  return [theme, toggle]
}
