import { isOverdue } from '../../lib/dates'
import { dueLabel } from '../../lib/format'
import { Chip } from '../../components/Chip'

type Props = {
  followUpDate: string
  done: boolean
  today: string
}

/** A follow-up's due day: `9 days overdue` on Raspberry, `Today` on Marigold, and `Tomorrow` or `Tue 22 Dec` otherwise (DSH-6). */
export function DueChip({ followUpDate, done, today }: Props) {
  const label = dueLabel(followUpDate, today)
  if (done)
    return (
      <Chip dot="var(--color-positive)" tint="var(--color-tint-green)">
        Done
      </Chip>
    )
  if (isOverdue(followUpDate, done, today))
    return (
      <Chip dot="var(--color-highlight)" tint="var(--color-tint-raspberry)">
        {label}
      </Chip>
    )
  if (followUpDate === today)
    return (
      <Chip dot="var(--color-secondary)" tint="var(--color-tint-marigold)">
        {label}
      </Chip>
    )
  return (
    <Chip dot="var(--color-muted)" tint="var(--color-tint-midnight)">
      {label}
    </Chip>
  )
}
