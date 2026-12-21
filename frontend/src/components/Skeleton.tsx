import { cn } from '../lib/cn'

/** Soft grey blocks where content will be (spec 2.6). */
export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn('animate-[shimmer_1.4s_ease-in-out_infinite] rounded-card bg-tint-midnight', className)}
    />
  )
}

/** A loading state with a plain message for screen readers. */
export function LoadingBlock({
  label = 'Loading',
  className,
  children,
}: {
  label?: string
  className?: string
  children?: React.ReactNode
}) {
  return (
    <div role="status" aria-label={label} className={className}>
      {children ?? <Skeleton className="h-40 w-full" />}
      <span className="sr-only">{label}…</span>
    </div>
  )
}
