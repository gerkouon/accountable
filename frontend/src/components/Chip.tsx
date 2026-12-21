import type { ReactNode } from 'react'
import { cn } from '../lib/cn'

type Props = {
  /** The colored dot. */
  dot: string
  /** The pale background. Text is always Midnight, so no small text sits on a bright color. */
  tint: string
  children: ReactNode
  className?: string
}

/** A fully round chip: pale tint, Midnight text and a colored dot (spec 2.6). */
export function Chip({ dot, tint, children, className }: Props) {
  return (
    <span
      className={cn('inline-flex h-6 items-center gap-1.5 rounded-full px-2.5 text-[12px] leading-4 font-medium whitespace-nowrap text-ink', className)}
      style={{ background: tint }}
    >
      <span aria-hidden="true" className="size-2 flex-none rounded-full" style={{ background: dot }} />
      {children}
    </span>
  )
}
