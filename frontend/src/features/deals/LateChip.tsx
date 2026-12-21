import { Chip } from '../../components/Chip'

/** RUL-8: shown beside the close date of an open deal that is past it. */
export function LateChip({ compact, title }: { compact?: boolean; title?: string }) {
  return (
    <span title={title}>
      <Chip dot="#EF476F" tint="#FCE2E8" compact={compact}>
        Late
      </Chip>
    </span>
  )
}
