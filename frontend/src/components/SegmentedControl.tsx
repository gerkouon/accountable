import { ToggleGroup } from 'radix-ui'
import type { ReactNode } from 'react'
import { cn } from '../lib/cn'

export type Segment<T extends string> = {
  value: T
  label: ReactNode
  /** For screen readers, when the label has more than words. */ name?: string
}

type Props<T extends string> = {
  label: string
  value: T
  onChange: (value: T) => void
  segments: readonly Segment<T>[]
  /** `large` is the size of the months selector in mockup 2 (42 px). The default (40 px) sits beside inputs in a table's toolbar. */
  size?: 'default' | 'large'
  className?: string
}

const SIZES = {
  default: { track: 'h-10 rounded-button', item: 'h-8 rounded-[9px] px-3.5 text-[13px]' },
  large: { track: 'h-[42px] rounded-[14px]', item: 'h-[34px] rounded-[10px] px-4 text-[14px]' },
} as const

/**
 * A row of choices where one is on: a Midnight track with the chosen one in white (mockup 2).
 * Arrow keys move between the choices, and the choice is always one of them.
 */
export function SegmentedControl<T extends string>({
  label,
  value,
  onChange,
  segments,
  size = 'default',
  className,
}: Props<T>) {
  const look = SIZES[size]
  return (
    <ToggleGroup.Root
      type="single"
      value={value}
      // Pressing the chosen one again would clear it. A segmented control always has a choice.
      onValueChange={(next) => next && onChange(next as T)}
      aria-label={label}
      className={cn('inline-flex items-center gap-0.5 bg-midnight p-1', look.track, className)}
    >
      {segments.map((segment) => (
        <ToggleGroup.Item
          key={segment.value}
          value={segment.value}
          aria-label={segment.name}
          className={cn(
            'inline-flex items-center gap-2 leading-5 font-medium whitespace-nowrap text-ink-on-dark transition-colors duration-100',
            look.item,
            'hover:text-white data-[state=on]:bg-segment-on data-[state=on]:font-semibold data-[state=on]:text-midnight',
          )}
        >
          {segment.label}
        </ToggleGroup.Item>
      ))}
    </ToggleGroup.Root>
  )
}
