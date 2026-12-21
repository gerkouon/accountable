import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { cn } from '../lib/cn'

export type ButtonVariant = 'primary' | 'secondary' | 'quiet' | 'danger'

const variants: Record<ButtonVariant, string> = {
  primary: 'bg-primary text-ink hover:bg-[color-mix(in_srgb,var(--color-primary)_86%,var(--color-ink))]',
  secondary: 'bg-secondary text-ink hover:bg-[color-mix(in_srgb,var(--color-secondary)_86%,var(--color-ink))]',
  quiet: 'bg-page text-ink hover:bg-[color-mix(in_srgb,var(--color-page)_88%,var(--color-ink))]',
  danger: 'bg-highlight-fill text-white hover:bg-[color-mix(in_srgb,var(--color-highlight-fill)_88%,black)]',
}

/** Class names for anything that should look like a button, such as a link. */
export function buttonClass(variant: ButtonVariant = 'primary', className?: string) {
  return cn(
    'inline-flex h-10 items-center justify-center gap-2 whitespace-nowrap rounded-button px-[18px] text-[14px] leading-5 font-semibold transition-colors duration-100 disabled:opacity-60',
    variants[variant],
    className,
  )
}

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant
  icon?: ReactNode
}

export function Button({ variant = 'primary', icon, className, children, type = 'button', ...rest }: Props) {
  return (
    <button type={type} className={buttonClass(variant, className)} {...rest}>
      {icon}
      {children}
    </button>
  )
}
