import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { chat, type Turn } from './api'
import { cancelWaiting, changeCard, stopRunning, withEvent, type Item } from './conversation'
import { readEvents, type CopilotEvent } from './events'
import { CopilotContext } from './useCopilot'

export const BROKE_OFF = 'The answer broke off. Try again.'

/**
 * Holds the conversation above the pages, so moving between them keeps it (CPL-2). It is gone on a reload, and on
 * signing out, when everything inside the sign-in gate is taken down.
 */
export function CopilotProvider({ children }: { children: ReactNode }) {
  const client = useQueryClient()
  const [open, setOpen] = useState(false)
  const [items, setItems] = useState<Item[]>([])
  const [working, setWorking] = useState(false)
  const history = useRef<unknown[]>([])
  const buttonRef = useRef<HTMLButtonElement>(null)
  const request = useRef<AbortController | null>(null)
  useEffect(() => () => request.current?.abort(), [])

  function receive(event: CopilotEvent) {
    if (event.type === 'messages') history.current = event.messages
    // CPL-12: the page shows a saved change without a reload.
    if (event.type === 'outcome' && event.state === 'done') void client.invalidateQueries()
    setItems((now) => withEvent(now, event))
  }

  /** A turn that broke off may or may not have saved its change, so the card says so and the page is read again. */
  function brokeOff(turn: Turn, started: boolean, message: string) {
    setItems((now) => {
      const stopped = stopRunning(now)
      if (!('decision' in turn)) return [...stopped, { kind: 'problem', text: message }]
      const card = stopped.find((item) => item.kind === 'card' && item.id === turn.decision.id)
      if (card?.kind !== 'card' || card.state !== 'deciding') return [...stopped, { kind: 'problem', text: message }]
      // A call that never got through can be tried again.
      if (!started) {
        return [...changeCard(stopped, card.id, { state: 'waiting' }), { kind: 'problem', text: message }]
      }
      return changeCard(stopped, card.id, { state: 'failed', message })
    })
    if (started) void client.invalidateQueries()
  }

  async function run(turn: Turn) {
    const controller = new AbortController()
    request.current = controller
    setWorking(true)
    let started = false
    // The server ends every turn with the conversation. Without it, the turn broke off.
    let ended = false
    try {
      const response = await chat(history.current, turn, controller.signal)
      started = true
      await readEvents(response, (event) => {
        ended = event.type === 'messages'
        receive(event)
      })
      if (!ended) brokeOff(turn, started, BROKE_OFF)
    } catch (error) {
      if (!controller.signal.aborted) brokeOff(turn, started, started ? BROKE_OFF : (error as Error).message)
    } finally {
      setWorking(false)
    }
  }

  const copilot = {
    open,
    items,
    working,
    buttonRef,
    toggle: () => setOpen((now) => !now),
    close: () => {
      setOpen(false)
      buttonRef.current?.focus()
    },
    say: (message: string) => {
      setItems((now) => [...cancelWaiting(now), { kind: 'you', text: message }])
      void run({ message })
    },
    decide: (id: string, confirm: boolean) => {
      setItems((now) => changeCard(now, id, { state: 'deciding' }))
      void run({ decision: { id, confirm } })
    },
  }

  return <CopilotContext value={copilot}>{children}</CopilotContext>
}
