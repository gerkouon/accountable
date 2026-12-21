import { Tooltip } from 'radix-ui'
import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { cn } from '../lib/cn'

type Props = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'aria-label'> & {
  /** The accessible name and the tooltip. Icon buttons always have one. */
  label: string
  children: ReactNode
}

/** A 32 px icon button with a tooltip (spec 2.6). */
export function IconButton({ label, children, className, type = 'button', ...rest }: Props) {
  return (
    <Tooltip.Root delayDuration={400}>
      <Tooltip.Trigger asChild>
        <button
          type={type}
          aria-label={label}
          className={cn(
            'inline-grid size-8 place-items-center rounded-[10px] text-muted transition-colors duration-100 hover:bg-page hover:text-ink',
            className,
          )}
          {...rest}
        >
          {children}
        </button>
      </Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Content
          side="top"
          sideOffset={6}
          className="z-50 rounded-lg bg-midnight px-2.5 py-2 text-[12px] leading-4 font-medium text-ink-on-dark shadow-lift"
        >
          {label}
        </Tooltip.Content>
      </Tooltip.Portal>
    </Tooltip.Root>
  )
}
