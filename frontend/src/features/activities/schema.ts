import { z } from 'zod'
import { fromDateTimeInput } from '../../lib/format'
import type { ActivityInput } from './api'

export const LOGGED_KINDS = [
  { key: 'note', name: 'Note' },
  { key: 'call', name: 'Call' },
  { key: 'email', name: 'Email' },
] as const

/**
 * Spec 1.2 and 2.7. The server checks the same rules, and stays the authority. `now` is the server's time from
 * `/api/meta`, so "not in the future" never depends on what time the browser's clock says. `readAt` is when `now`
 * arrived, by that clock: it is used only to measure how long ago that was.
 */
export function activitySchema(now: string, readAt?: number) {
  const serverNow = () => new Date(now).getTime() + (readAt ? Date.now() - readAt : 0)
  return z.object({
    kind: z.enum(['note', 'call', 'email'], 'Choose a type.'),
    description: z
      .string()
      .trim()
      .min(1, 'Enter a description.')
      .max(2000, 'Description can be up to 2,000 characters.'),
    // What a `datetime-local` field holds: the viewer's own time, to the minute.
    occurred_at: z.string().superRefine((value, context) => {
      const utc = fromDateTimeInput(value)
      if (!utc) return context.addIssue({ code: 'custom', message: 'Choose when it happened.' })
      if (new Date(utc).getTime() > serverNow())
        context.addIssue({ code: 'custom', message: "Choose a time that isn't in the future." })
    }),
    follow_up_date: z.string().regex(/^(\d{4}-\d{2}-\d{2})?$/, 'Enter a valid date.'),
  })
}

export type ActivityFormValues = z.infer<ReturnType<typeof activitySchema>>

/** A blank follow-up date is sent as nothing. `startedAt` is the time the form opened with, to tell whether it was touched. */
export function toActivityInput(values: ActivityFormValues, startedAt?: string): ActivityInput {
  return {
    kind: values.kind,
    description: values.description,
    ...(values.occurred_at === startedAt ? {} : { occurred_at: fromDateTimeInput(values.occurred_at) }),
    follow_up_date: values.follow_up_date || null,
  }
}
