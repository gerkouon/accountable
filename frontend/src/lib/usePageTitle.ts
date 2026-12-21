import { useEffect } from 'react'

/** Sets the tab title to `Name · Accountable`. */
export function usePageTitle(name: string) {
  useEffect(() => {
    document.title = `${name} · Accountable`
  }, [name])
}
