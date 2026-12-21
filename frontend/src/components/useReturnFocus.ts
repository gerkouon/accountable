import { useRef } from 'react'

/**
 * Puts focus back where it was when a dialog closes (QUA-2). Radix does this for a dialog that has its own trigger button. These
 * dialogs are opened by a page's state, so Radix doesn't know the button, and focus would drop to the top of the page. Spread the result
 * on `Dialog.Content`.
 *
 * If the button is gone by then, such as the Delete button of a row that was just deleted, Radix does what it does by default.
 */
export function useReturnFocus() {
  const opener = useRef<HTMLElement | null>(null)
  return {
    onOpenAutoFocus: () => {
      opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    },
    onCloseAutoFocus: (event: Event) => {
      const target = opener.current
      opener.current = null
      if (target?.isConnected) {
        event.preventDefault()
        target.focus()
      }
    },
  }
}
