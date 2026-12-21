import { ToggleGroup } from 'radix-ui'
import type { ReactNode } from 'react'
import { cn } from '../lib/cn'

export type Segment<T extends string> = { value: T; label: ReactNode; /** For screen readers, when the label has more than words. */ name?: string }

type Props<T extends string> = {
  label: string
  value: T
  onChange: (value: T) => void
  segments: readonly Segment<T>[]
  className?: string
}

/**
 * A row of choices where one is on: a Midnight track with the chosen one in white (mockup 2).
 * Arrow keys move between the choices, and the choice is always one of them.
 */
export function SegmentedControl<T extends string>({ label, value, onChange, segments, className }: Props<T>) {
  return (
    <ToggleGroup.Root
      type="single"
      value={value}
      // Pressing the chosen one again would clear it. A segmented control always has a choice.
      onValueChange={(next) => next && onChange(next as T)}
      aria-label={label}
      className={cn('inline-flex h-10 items-center gap-0.5 rounded-button bg-ink p-1', className)}
    >
      {segments.map((segment) => (
        <ToggleGroup.Item
          key={segment.value}
          value={segment.value}
          aria-label={segment.name}
          className={cn(
            'inline-flex h-8 items-center gap-2 rounded-[9px] px-3.5 text-[13px] leading-5 font-medium whitespace-nowrap text-ink-on-dark transition-colors duration-100',
            'hover:text-white data-[state=on]:bg-panel data-[state=on]:font-semibold data-[state=on]:text-ink',
          )}
        >
          {segment.label}
        </ToggleGroup.Item>
      ))}
    </ToggleGroup.Root>
  )
}
