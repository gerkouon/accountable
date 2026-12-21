import { Check } from 'lucide-react'
import { cn } from '../../lib/cn'

type Props = {
  checked: boolean
  onChange: (checked: boolean) => void
  /** Names the follow-up for screen readers, such as `Mark done: Call back about the quote`. */
  label: string
  disabled?: boolean
}

/** A round checkbox. It is a real checkbox, so the keyboard and screen readers work as they do everywhere (DET-8). */
export function DoneCheckbox({ checked, onChange, label, disabled }: Props) {
  return (
    <span className="relative inline-grid size-6 flex-none place-items-center">
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        aria-label={label}
        onChange={(event) => onChange(event.target.checked)}
        className="peer absolute inset-0 size-full cursor-pointer opacity-0 disabled:cursor-default"
      />
      <span
        aria-hidden="true"
        className={cn(
          'grid size-6 place-items-center rounded-full border-2 border-outline bg-panel transition-colors duration-100',
          'peer-hover:border-ink peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-info',
          checked ? 'border-primary bg-primary text-midnight' : 'text-ink',
        )}
      >
        {checked ? <Check size={14} strokeWidth={3} /> : null}
      </span>
    </span>
  )
}
