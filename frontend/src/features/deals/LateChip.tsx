import { Chip } from '../../components/Chip'

/** RUL-8: shown beside the close date of an open deal that is past it. */
export function LateChip({ className, title }: { className?: string; title?: string }) {
  return (
    <span title={title}>
      <Chip dot="#EF476F" tint="#FCE2E8" className={className}>
        Late
      </Chip>
    </span>
  )
}
