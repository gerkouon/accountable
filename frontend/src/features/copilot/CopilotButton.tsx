import { Sparkles } from 'lucide-react'
import { cn } from '../../lib/cn'
import { useCopilot } from './useCopilot'

/** CPL-1: in the top bar of every page. */
export function CopilotButton() {
  const { open, toggle, buttonRef } = useCopilot()
  return (
    <button
      ref={buttonRef}
      type="button"
      aria-expanded={open}
      onClick={toggle}
      className={cn(
        'inline-flex h-10 items-center gap-2 rounded-button px-[18px] text-[14px] leading-5 font-semibold transition-colors duration-100',
        open ? 'bg-primary text-midnight' : 'bg-midnight text-ink-on-dark',
      )}
    >
      <Sparkles size={18} aria-hidden="true" />
      Copilot
    </button>
  )
}
