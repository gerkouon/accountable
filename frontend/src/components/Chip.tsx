import type { ReactNode } from 'react'
import { cn } from '../lib/cn'

type Props = {
  /** The colored dot. */
  dot: string
  /** The pale background. Text is always Midnight, so no small text sits on a bright color. */
  tint: string
  children: ReactNode
  /** 20 px high instead of 24, for a tight spot such as a pipeline card (mockup 2). */
  compact?: boolean
  className?: string
}

/** A fully round chip: pale tint, Midnight text and a colored dot (spec 2.6). */
export function Chip({ dot, tint, children, compact = false, className }: Props) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full text-[12px] leading-4 font-medium whitespace-nowrap text-ink',
        compact ? 'h-5 px-2' : 'h-6 px-2.5',
        className,
      )}
      style={{ background: tint }}
    >
      <span aria-hidden="true" className="size-2 flex-none rounded-full" style={{ background: dot }} />
      {children}
    </span>
  )
}
