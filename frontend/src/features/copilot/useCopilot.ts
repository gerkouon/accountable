import { createContext, useContext, type RefObject } from 'react'
import type { Item } from './conversation'

export type Copilot = {
  open: boolean
  items: Item[]
  /** True while a turn is on its way. */
  working: boolean
  /** The button in the top bar, which gets the focus back when the panel closes. */
  buttonRef: RefObject<HTMLButtonElement | null>
  toggle: () => void
  close: () => void
  say: (message: string) => void
  decide: (id: string, confirm: boolean) => void
}

export const CopilotContext = createContext<Copilot | null>(null)

export function useCopilot(): Copilot {
  const copilot = useContext(CopilotContext)
  if (!copilot) throw new Error('useCopilot needs a CopilotProvider')
  return copilot
}
