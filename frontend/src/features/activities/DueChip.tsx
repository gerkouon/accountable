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
      <Chip dot="#07796E" tint="#D7F8F0">
        Done
      </Chip>
    )
  if (isOverdue(followUpDate, done, today))
    return (
      <Chip dot="#EF476F" tint="#FCE2E8">
        {label}
      </Chip>
    )
  if (followUpDate === today)
    return (
      <Chip dot="#FFC145" tint="#FFF5E1">
        {label}
      </Chip>
    )
  return (
    <Chip dot="#456C79" tint="#E1E7EA">
      {label}
    </Chip>
  )
}
