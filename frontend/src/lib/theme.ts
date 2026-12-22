/**
 * Light, Dark or System (THM-1 to THM-3). The choice belongs to this browser, not to the data. The small script in
 * index.html reads and applies it in the same way before the first paint, so the two must stay alike.
 */
import { useLayoutEffect, useSyncExternalStore } from 'react'

export type ThemeChoice = 'light' | 'dark' | 'system'

/** What the page is drawn in. */
type Mode = 'light' | 'dark'

export const THEME_KEY = 'accountable.theme'
const DEVICE_IS_DARK = '(prefers-color-scheme: dark)'

const listeners = new Set<() => void>()
// A choice that could not be saved, because storage is blocked. It lasts until the page is reloaded.
let unsaved: ThemeChoice | null = null

/** Light unless Dark or System was saved (THM-1). */
export function readChoice(): ThemeChoice {
  if (unsaved) return unsaved
  try {
    const saved = localStorage.getItem(THEME_KEY)
    return saved === 'dark' || saved === 'system' ? saved : 'light'
  } catch {
    return 'light'
  }
}

function saveChoice(choice: ThemeChoice) {
  try {
    localStorage.setItem(THEME_KEY, choice)
    unsaved = null
  } catch {
    unsaved = choice
  }
  listeners.forEach((listener) => listener())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** The choice, and a way to change it. */
export function useTheme(): [ThemeChoice, (choice: ThemeChoice) => void] {
  return [useSyncExternalStore(subscribe, readChoice), saveChoice]
}

/** The attribute picks the colors in styles/index.css. `color-scheme` covers what the browser draws itself. */
function applyMode(mode: Mode) {
  const root = document.documentElement
  root.dataset.theme = mode
  root.style.colorScheme = mode
}

/** Put once at the root. It keeps the page in the chosen mode, and with System in the device's, as that changes. */
export function FollowTheme() {
  const [choice] = useTheme()
  useLayoutEffect(() => {
    if (choice !== 'system') return applyMode(choice)
    const device = window.matchMedia(DEVICE_IS_DARK)
    const follow = () => applyMode(device.matches ? 'dark' : 'light')
    follow()
    device.addEventListener('change', follow)
    return () => device.removeEventListener('change', follow)
  }, [choice])
  return null
}
