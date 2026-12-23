import { Check, LoaderCircle, X } from 'lucide-react'
import type { ToolState } from './events'

const STATES = {
  running: { Icon: LoaderCircle, spin: 'animate-spin', word: 'Running' },
  done: { Icon: Check, spin: '', word: 'Done' },
  failed: { Icon: X, spin: '', word: 'Failed' },
}

/** CPL-3: one tool, as it is used. */
export function ToolLine({ label, state }: { label: string; state: ToolState }) {
  const { Icon, spin, word } = STATES[state]
  return (
    <p className="type-caption flex items-start gap-2 text-muted">
      <Icon size={14} aria-hidden="true" className={`mt-px flex-none ${spin}`} />
      <span className="sr-only">{word}:</span>
      <span className="min-w-0 break-words">{label}</span>
    </p>
  )
}
