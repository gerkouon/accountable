import { X } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { Button } from '../../components/Button'
import { IconButton } from '../../components/IconButton'
import { cn } from '../../lib/cn'
import { useCopilotStatus } from './api'
import { ChangeCard } from './ChangeCard'
import type { Item } from './conversation'
import { ToolLine } from './ToolLine'
import { useCopilot } from './useCopilot'

export const EMPTY_PANEL = 'Ask about your records, or ask for a change. Which deals are closing this month?'
export const NO_KEY = "The Copilot isn't set up. It needs an OpenRouter key."
const MAX_LENGTH = 2000

/** The panel beside the page (CPL-1). The space it covers is kept free by `--aside` in the styles. */
export function CopilotPanel() {
  const { open } = useCopilot()
  return open ? <Panel /> : null
}

function Panel() {
  const { close } = useCopilot()
  const panel = useRef<HTMLElement>(null)

  useEffect(() => {
    const element = panel.current!
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') close()
    }
    element.addEventListener('keydown', onKeyDown)
    return () => element.removeEventListener('keydown', onKeyDown)
  }, [close])

  return (
    <div data-aside="" className="w-[376px] flex-none">
      <div className="fixed inset-y-0 right-0 z-20 w-[376px] bg-page py-4 pr-4">
        <aside ref={panel} aria-label="Copilot" className="flex h-full flex-col rounded-panel bg-panel shadow-panel">
          <header className="flex items-center justify-between gap-3 px-4 pt-4 pb-3">
            <h2 className="type-panel-title">Copilot</h2>
            <IconButton label="Close Copilot" onClick={close}>
              <X size={18} aria-hidden="true" />
            </IconButton>
          </header>
          <Conversation />
          <MessageBox />
        </aside>
      </div>
    </div>
  )
}

function Conversation() {
  const { items, decide } = useCopilot()
  const status = useCopilotStatus()
  const end = useRef<HTMLDivElement>(null)
  useEffect(() => {
    // In braces: Chrome's scrollIntoView returns a value, and an effect may only return a clean-up.
    end.current?.scrollIntoView({ block: 'end' })
  }, [items])

  const problem = status.error?.message ?? (status.data?.ready === false ? NO_KEY : null)
  return (
    <div className="scroll-thin min-h-0 flex-1 overflow-y-auto px-4 pb-3">
      {items.length === 0 ? <p className="text-muted">{EMPTY_PANEL}</p> : null}
      {/* Read out by screen readers as answers and cards arrive. */}
      <div role="log" aria-label="Conversation" className="flex flex-col gap-3">
        {items.map((item, index) => (
          <Entry key={index} item={item} onDecide={decide} />
        ))}
      </div>
      {problem ? <Problem text={problem} className="mt-3" /> : null}
      <div ref={end} />
    </div>
  )
}

function Entry({ item, onDecide }: { item: Item; onDecide: (id: string, confirm: boolean) => void }) {
  switch (item.kind) {
    case 'you':
      return (
        <p className="max-w-[85%] self-end rounded-card bg-page px-3 py-2 break-words whitespace-pre-wrap">
          {item.text}
        </p>
      )
    // CPL-4: text and nothing else, so no link or image in it can load anything.
    case 'answer':
      return <p className="break-words whitespace-pre-wrap">{item.text}</p>
    case 'problem':
      return <Problem text={item.text} />
    case 'tool':
      return <ToolLine label={item.label} state={item.state} />
    case 'card':
      return <ChangeCard card={item} onDecide={(confirm) => onDecide(item.id, confirm)} />
  }
}

function Problem({ text, className }: { text: string; className?: string }) {
  return <p className={cn('rounded-card bg-tint-raspberry px-3 py-2', className)}>{text}</p>
}

function MessageBox() {
  const { say, working } = useCopilot()
  const ready = useCopilotStatus().data?.ready === true
  const [text, setText] = useState('')
  const box = useRef<HTMLTextAreaElement>(null)
  // On opening, and again when a turn ends, as the button that was pressed may be gone.
  useEffect(() => {
    if (!working) box.current?.focus()
  }, [working])

  const off = working || !ready
  function send(event?: FormEvent) {
    event?.preventDefault()
    const message = text.trim()
    if (off || !message) return
    setText('')
    say(message)
    box.current?.focus()
  }

  function onKeyDown(event: KeyboardEvent) {
    if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return
    event.preventDefault()
    send()
  }

  return (
    <form onSubmit={send} className="flex items-end gap-2 px-4 pb-4">
      <textarea
        ref={box}
        aria-label="Ask or tell the Copilot"
        placeholder="Ask or tell the Copilot"
        rows={3}
        maxLength={MAX_LENGTH}
        // Read-only and not disabled, so the focus stays and Escape still closes the panel.
        readOnly={off}
        aria-disabled={off}
        value={text}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={onKeyDown}
        className="min-w-0 flex-1 resize-none rounded-input border border-outline bg-panel px-3 py-2 text-[14px] leading-5 text-ink placeholder:text-muted aria-disabled:opacity-60"
      />
      <Button type="submit" disabled={off}>
        Send
      </Button>
    </form>
  )
}
