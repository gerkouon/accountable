/** What the panel shows, and how each event changes it. */
import type { CopilotEvent, Outcome, ToolState } from './events'

export type CardState = 'waiting' | 'deciding' | Outcome

export type Card = { kind: 'card'; id: string; title: string; lines: string[]; state: CardState; message?: string }

export type Item =
  | { kind: 'you'; text: string }
  | { kind: 'answer'; text: string }
  | { kind: 'problem'; text: string }
  | { kind: 'tool'; id: string; label: string; state: ToolState }
  | Card

export function changeCard(items: Item[], id: string, change: Partial<Card>): Item[] {
  return items.map((item) => (item.kind === 'card' && item.id === id ? { ...item, ...change } : item))
}

/** A new message cancels the change that was waiting (CPL-11). */
export function cancelWaiting(items: Item[]): Item[] {
  return items.map((item) =>
    item.kind === 'card' && item.state === 'waiting' ? { ...item, state: 'cancelled' } : item,
  )
}

export function withEvent(items: Item[], event: CopilotEvent): Item[] {
  switch (event.type) {
    case 'tool': {
      const line: Item = { kind: 'tool', id: event.id, label: event.label, state: event.state }
      const known = items.some((item) => item.kind === 'tool' && item.id === event.id)
      return known
        ? items.map((item) => (item.kind === 'tool' && item.id === event.id ? line : item))
        : [...items, line]
    }
    case 'proposal':
      return [...items, { kind: 'card', id: event.id, title: event.title, lines: event.lines, state: 'waiting' }]
    case 'outcome':
      return changeCard(items, event.id, { state: event.state, message: event.message })
    case 'answer':
      return [...items, { kind: 'answer', text: event.text }]
    case 'error':
      return [...items, { kind: 'problem', text: event.message }]
    case 'messages':
      return items
  }
}

/** When a turn breaks off, nothing is left looking as if it were still running. */
export function stopRunning(items: Item[]): Item[] {
  return items.map((item) => (item.kind === 'tool' && item.state === 'running' ? { ...item, state: 'failed' } : item))
}
