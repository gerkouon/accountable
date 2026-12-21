import type { HTMLAttributes } from 'react'
import { cn } from '../lib/cn'

/** A white panel: 20 px corners, 24 px padding, a soft shadow and no outline (spec 2.6). */
export function Panel({ className, ...rest }: HTMLAttributes<HTMLElement>) {
  return <section className={cn('min-w-0 rounded-panel bg-panel p-6 shadow-panel', className)} {...rest} />
}
