import { formatMoney } from '../lib/format'
import { cn } from '../lib/cn'

/** An amount in dollars, in the mono face: `USD 48,000`. */
export function Money({ value, className }: { value: number; className?: string }) {
  return <span className={cn('mono whitespace-nowrap', className)}>{formatMoney(value)}</span>
}
