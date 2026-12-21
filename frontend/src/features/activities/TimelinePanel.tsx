import { Plus } from 'lucide-react'
import { useState } from 'react'
import { ApiError } from '../../api/client'
import { useMeta } from '../../api/meta'
import { Button } from '../../components/Button'
import { ConfirmDelete } from '../../components/ConfirmDelete'
import { ErrorState } from '../../components/ErrorState'
import { Panel } from '../../components/Panel'
import { LoadingBlock, Skeleton } from '../../components/Skeleton'
import { plural } from '../../lib/format'
import { toast } from '../../lib/toast'
import { ActivityForm } from './ActivityForm'
import { useDeleteActivity, useSetFollowUpDone, useTimeline, type About, type TimelineEntry } from './api'
import { Timeline } from './Timeline'

type Props = {
  about: About
  /** On a contact's page, entries from a deal name it and link to it (DET-6). */
  showDeal?: boolean
  className?: string
}

/** The Timeline panel of a contact or a deal: the Log activity button, the entries, and edit, delete and Done on them (DET-5 to DET-8). */
export function TimelinePanel({ about, showDeal = false, className }: Props) {
  const { today } = useMeta()
  const { data, isPending, error, refetch } = useTimeline(about)
  const [logging, setLogging] = useState(false)
  const [editing, setEditing] = useState<TimelineEntry | null>(null)
  const [deleting, setDeleting] = useState<TimelineEntry | null>(null)
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const remove = useDeleteActivity()
  const setDone = useSetFollowUpDone()

  // A tick shows at once, held in plain state so the checkbox doesn't snap back while the server answers. Each one stays
  // until the refreshed list agrees with it, so the old value never flashes back, and goes if its save fails.
  const [pendingDone, setPendingDone] = useState<ReadonlyMap<number, boolean>>(new Map())
  const forget = (ids: number[]) =>
    setPendingDone((current) => new Map([...current].filter(([id]) => !ids.includes(id))))
  // Adjusted while rendering, as React advises for state that follows other data. It ends once nothing is left to drop.
  const settled = setDone.isPending
    ? []
    : [...pendingDone].filter(([id, done]) => {
        const current = data?.find((entry) => entry.id === id)
        return !current || current.follow_up_done === done
      })
  if (settled.length > 0) forget(settled.map(([id]) => id))
  const entries = (data ?? []).map((entry) => ({
    ...entry,
    follow_up_done: pendingDone.get(entry.id) ?? entry.follow_up_done,
  }))

  // `mutateAsync`, not `mutate` with `onError`: that callback only runs for the latest tick, and would lose an earlier failure.
  const changeDone = async (entry: TimelineEntry, done: boolean) => {
    setPendingDone((current) => new Map(current).set(entry.id, done))
    try {
      await setDone.mutateAsync({ id: entry.id, done })
    } catch (failure) {
      forget([entry.id])
      toast.error(failure instanceof ApiError ? failure.detail : 'The follow-up could not be saved. Try again.')
    }
  }

  return (
    <Panel className={className} aria-labelledby={`timeline-title-${about.type}`}>
      <div className="mb-4 flex items-start justify-between gap-4">
        <div>
          <h2 id={`timeline-title-${about.type}`} className="type-panel-title mb-1">
            Timeline
          </h2>
          <p className="type-caption text-muted">{data ? plural(data.length, 'entry', 'entries') : 'Newest first'}</p>
        </div>
        <Button variant="quiet" icon={<Plus size={16} aria-hidden="true" />} onClick={() => setLogging(true)}>
          Log activity
        </Button>
      </div>
      {isPending ? (
        <LoadingBlock label="Loading the timeline" className="grid gap-4">
          <Skeleton className="h-14" />
          <Skeleton className="h-14" />
        </LoadingBlock>
      ) : error && !data ? (
        <ErrorState message={error.message} onRetry={() => void refetch()} />
      ) : (
        <Timeline
          entries={entries}
          showDeal={showDeal}
          today={today}
          onEdit={setEditing}
          onDelete={setDeleting}
          onDoneChange={(entry, done) => void changeDone(entry, done)}
        />
      )}
      <ActivityForm open={logging} onOpenChange={setLogging} about={about} />
      <ActivityForm open={editing !== null} onOpenChange={(open) => !open && setEditing(null)} entry={editing} />
      <ConfirmDelete
        open={deleting !== null}
        onOpenChange={(open) => {
          if (!open) {
            setDeleting(null)
            setDeleteError(null)
          }
        }}
        title="Delete this activity?"
        consequence="This can't be undone."
        pending={remove.isPending}
        error={deleteError}
        onConfirm={async () => {
          if (!deleting) return
          setDeleteError(null)
          try {
            await remove.mutateAsync(deleting.id)
            toast.success('Activity deleted.')
            setDeleting(null)
          } catch (failure) {
            setDeleteError(
              failure instanceof ApiError ? failure.detail : 'The activity could not be deleted. Try again.',
            )
          }
        }}
      />
    </Panel>
  )
}
