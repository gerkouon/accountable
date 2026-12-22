import { cn } from '../lib/cn'
import { formatDate, teamDate } from '../lib/format'

type Props = {
  record: { created_at: string; added_by: string }
  className?: string
}

/** Who added a record, and on which day in the team's time zone (AUTH-9). */
export function AddedBy({ record, className }: Props) {
  return (
    <p className={cn('text-[12px] leading-4 text-muted', className)}>
      Added {formatDate(teamDate(record.created_at))} by {record.added_by}.
    </p>
  )
}
