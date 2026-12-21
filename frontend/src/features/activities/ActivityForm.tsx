import { zodResolver } from '@hookform/resolvers/zod'
import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useEffectEvent, useMemo, useState } from 'react'
import { useForm } from 'react-hook-form'
import { ApiError } from '../../api/client'
import { metaQueryKey, useMeta } from '../../api/meta'
import { FormDialog } from '../../components/FormDialog'
import { DateField, SelectField, TextArea, TextField } from '../../components/fields'
import { toDateTimeInput } from '../../lib/format'
import { toast } from '../../lib/toast'
import { useLogActivity, useUpdateActivity, type About, type TimelineEntry } from './api'
import { activitySchema, LOGGED_KINDS, toActivityInput, type ActivityFormValues } from './schema'

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** What a new activity is about. Not needed when editing, because that never changes. */
  about?: About
  /** Leave out to log a new one. */
  entry?: TimelineEntry | null
}

const FIELDS: (keyof ActivityFormValues)[] = ['kind', 'description', 'occurred_at', 'follow_up_date']

function startValues(now: string, entry?: TimelineEntry | null): ActivityFormValues {
  if (entry) {
    return {
      kind: entry.kind as ActivityFormValues['kind'],
      description: entry.description,
      occurred_at: toDateTimeInput(entry.occurred_at),
      follow_up_date: entry.follow_up_date ?? '',
    }
  }
  // "When" starts as now, as the server tells it, and not as this computer's clock says (call 4).
  return { kind: 'note', description: '', occurred_at: toDateTimeInput(now), follow_up_date: '' }
}

/** Log, and edit, in a dialog (DET-5). Server refusals show next to their field. */
export function ActivityForm({ open, onOpenChange, about, entry }: Props) {
  const editing = !!entry
  const { now } = useMeta()
  const queryClient = useQueryClient()
  const log = useLogActivity(about ?? { type: 'contact', id: 0 })
  const update = useUpdateActivity(entry?.id ?? 0)
  const [formError, setFormError] = useState<string | null>(null)
  // When `now` arrived. On a page that has sat open it is old, so the check adds the time that has gone by since.
  const readAt = queryClient.getQueryState(metaQueryKey)?.dataUpdatedAt
  const schema = useMemo(() => activitySchema(now, readAt), [now, readAt])

  const {
    register,
    handleSubmit,
    reset,
    setError,
    setValue,
    formState: { errors, dirtyFields },
  } = useForm<ActivityFormValues>({ resolver: zodResolver(schema), defaultValues: startValues(now, entry) })

  // A refusal belongs to the visit it happened on, so each time the dialog opens or closes it starts without one.
  const [wasOpen, setWasOpen] = useState(open)
  if (open !== wasOpen) {
    setWasOpen(open)
    setFormError(null)
  }

  // An effect event reads `now` without depending on it: the time shouldn't change under a person who is typing.
  const fillForm = useEffectEvent(() => reset(startValues(now, entry)))
  useEffect(() => {
    if (!open) return
    fillForm()
    // The app may have been open for hours, so ask the server what time it is now. It arrives below.
    if (!entry) void queryClient.refetchQueries({ queryKey: metaQueryKey })
  }, [open, entry, queryClient])

  // A new activity's time follows the server's clock until the person touches the field.
  useEffect(() => {
    if (open && !entry && !dirtyFields.occurred_at) setValue('occurred_at', toDateTimeInput(now))
  }, [open, entry, now, dirtyFields.occurred_at, setValue])

  const mutation = editing ? update : log

  const submit = handleSubmit(async (values) => {
    setFormError(null)
    try {
      // An edit doesn't send a time that is still the entry's own, so it doesn't shift its seconds.
      await mutation.mutateAsync(toActivityInput(values, entry ? toDateTimeInput(entry.occurred_at) : undefined))
      toast.success(editing ? 'Activity saved.' : 'Activity logged.')
      onOpenChange(false)
    } catch (error) {
      if (error instanceof ApiError && error.status === 422) {
        const fields = error.fieldErrors
        const known = Object.keys(fields).filter((name): name is keyof ActivityFormValues =>
          (FIELDS as string[]).includes(name),
        )
        known.forEach((name) => setError(name, { message: fields[name] }))
        if (known.length > 0) return
      }
      setFormError(error instanceof Error ? error.message : 'Something went wrong. Try again.')
    }
  })

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={editing ? 'Edit activity' : 'Log activity'}
      description="Fields marked * are required."
      onSubmit={submit}
      pending={mutation.isPending}
      error={formError}
    >
      <SelectField label="Type" required error={errors.kind?.message} {...register('kind')}>
        {LOGGED_KINDS.map((kind) => (
          <option key={kind.key} value={kind.key}>
            {kind.name}
          </option>
        ))}
      </SelectField>
      <TextArea
        label="Description"
        required
        rows={4}
        error={errors.description?.message}
        {...register('description')}
      />
      <div className="grid grid-cols-2 gap-4">
        <TextField
          label="When"
          required
          type="datetime-local"
          error={errors.occurred_at?.message}
          {...register('occurred_at')}
        />
        <DateField label="Follow-up date" error={errors.follow_up_date?.message} {...register('follow_up_date')} />
      </div>
    </FormDialog>
  )
}
