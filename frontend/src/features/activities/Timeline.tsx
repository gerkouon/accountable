import { Pencil, Trash2 } from 'lucide-react'
import { Link } from 'react-router'
import { AddedBy } from '../../components/AddedBy'
import { EmptyState } from '../../components/EmptyState'
import { IconButton } from '../../components/IconButton'
import { formatDate, formatWhen, teamDate } from '../../lib/format'
import type { TimelineEntry } from './api'
import { DoneCheckbox } from './DoneCheckbox'
import { DueChip } from './DueChip'
import { EntryIcon, kindName } from './EntryIcon'

type Props = {
  /** Already newest first, as the server sends them (DET-6). */
  entries: TimelineEntry[]
  /** On a contact's page an entry that came from a deal names the deal and links to it (DET-6). On a deal's own page it would only repeat the title. */
  showDeal?: boolean
  today: string
  onEdit: (entry: TimelineEntry) => void
  onDelete: (entry: TimelineEntry) => void
  onDoneChange: (entry: TimelineEntry, done: boolean) => void
}

/** A timeline: an icon for each kind, the text, when it happened, and a follow-up line when there is one (DET-6). */
export function Timeline({ entries, showDeal = false, today, onEdit, onDelete, onDoneChange }: Props) {
  if (entries.length === 0) {
    return <EmptyState title="Nothing logged yet.">Log a note, call or email.</EmptyState>
  }
  return (
    <ol aria-label="Timeline entries" className="grid">
      {entries.map((entry, index) => {
        const last = index === entries.length - 1
        const day = formatDate(teamDate(entry.occurred_at))
        const kind = kindName(entry.kind).toLowerCase()
        return (
          <li
            key={entry.id}
            data-kind={entry.kind}
            // The thin line that joins one icon to the next.
            className={
              last
                ? 'relative flex gap-3 pb-1'
                : 'relative flex gap-3 pb-5 before:absolute before:top-9 before:bottom-1 before:left-[15.5px] before:w-px before:bg-divider'
            }
          >
            <EntryIcon kind={entry.kind} />
            <div className="min-w-0 flex-1">
              <p className="type-caption flex flex-wrap items-center gap-x-2 text-muted">
                <span className="font-semibold text-ink">{kindName(entry.kind)}</span>
                <span aria-hidden="true">·</span>
                <time dateTime={entry.occurred_at}>{formatWhen(entry.occurred_at)}</time>
                {showDeal && entry.deal_id !== null && entry.deal_name ? (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>
                      Deal{' '}
                      <Link
                        to={`/deals/${entry.deal_id}`}
                        className="font-semibold text-link underline-offset-2 hover:underline"
                      >
                        {entry.deal_name}
                      </Link>
                    </span>
                  </>
                ) : null}
              </p>
              <p className="mt-0.5 break-words whitespace-pre-wrap">{entry.description}</p>
              <AddedBy record={entry} className="mt-1" />
              {entry.follow_up_date ? (
                <div className="mt-2 flex flex-wrap items-center gap-2.5 rounded-input bg-page px-3 py-2">
                  <DoneCheckbox
                    checked={entry.follow_up_done}
                    onChange={(done) => onDoneChange(entry, done)}
                    label={`${entry.follow_up_done ? 'Mark not done' : 'Mark done'}: follow-up on ${kind} of ${day}`}
                  />
                  <span className="type-caption text-muted">
                    Follow-up <span className="font-semibold text-ink">{formatDate(entry.follow_up_date)}</span>
                  </span>
                  <DueChip followUpDate={entry.follow_up_date} done={entry.follow_up_done} today={today} />
                </div>
              ) : null}
            </div>
            {entry.editable ? (
              <div className="flex flex-none items-start gap-0.5">
                <IconButton label={`Edit ${kind} of ${day}`} onClick={() => onEdit(entry)}>
                  <Pencil size={16} aria-hidden="true" />
                </IconButton>
                <IconButton label={`Delete ${kind} of ${day}`} onClick={() => onDelete(entry)}>
                  <Trash2 size={16} aria-hidden="true" />
                </IconButton>
              </div>
            ) : null}
          </li>
        )
      })}
    </ol>
  )
}
