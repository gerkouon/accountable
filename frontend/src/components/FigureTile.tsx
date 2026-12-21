import type { ReactNode } from 'react'
import { cn } from '../lib/cn'

export type TileTone = 'green' | 'gold' | 'coral' | 'white'

const TONES: Record<TileTone, { fill: string; icon: string }> = {
  green: { fill: 'bg-primary text-midnight', icon: 'bg-white/50' },
  gold: { fill: 'bg-secondary text-midnight', icon: 'bg-white/50' },
  coral: { fill: 'bg-tertiary text-midnight', icon: 'bg-white/50' },
  white: { fill: 'bg-panel text-ink', icon: 'bg-tint-raspberry' },
}

type Props = {
  tone: TileTone
  title: string
  /** The icon in the round badge. */
  icon: ReactNode
  /** The figure, at the bottom. Money goes in `Figure`. */
  children: ReactNode
  /** The one-line caption under the figure. */
  caption?: ReactNode
  /** Something that sits in the bottom right corner, such as a sparkline. */
  corner?: ReactNode
  className?: string
}

/** A figure tile: a solid brand color with Midnight text (the first three), or a panel with ink (spec 2.6). */
export function FigureTile({ tone, title, icon, children, caption, corner, className }: Props) {
  const look = TONES[tone]
  return (
    <section
      aria-label={title}
      className={cn(
        'relative flex min-h-[164px] flex-col overflow-hidden rounded-panel px-6 pt-[22px] pb-5 shadow-panel',
        look.fill,
        className,
      )}
    >
      <div className="flex items-center justify-between text-[15px] leading-5 font-semibold">
        <h2>{title}</h2>
        <span aria-hidden="true" className={cn('grid size-[38px] place-items-center rounded-full', look.icon)}>
          {icon}
        </span>
      </div>
      <div className="mt-auto">{children}</div>
      {caption ? <p className="mt-1 text-[13px] leading-[18px] font-medium">{caption}</p> : null}
      {corner ? <div className="absolute right-[18px] bottom-[18px]">{corner}</div> : null}
    </section>
  )
}

/** A money figure at 36 px with `USD` beside it, as in the mockup. */
export function Figure({ value, className }: { value: number; className?: string }) {
  return (
    <p className={cn('type-figure', className)}>
      <span className="font-mono text-[15px] leading-5 font-semibold tracking-normal">{'USD '}</span>
      {new Intl.NumberFormat('en-US').format(value)}
    </p>
  )
}
