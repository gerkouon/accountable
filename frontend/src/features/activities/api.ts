import { useMutation, useQuery } from '@tanstack/react-query'
import { api } from '../../api/client'

export type EntryKind = 'note' | 'call' | 'email' | 'stage_move' | 'became_customer'

/** One line of a timeline: something a person logged, or an entry the app wrote (RUL-6). */
export type TimelineEntry = {
  id: number
  kind: EntryKind
  description: string
  occurred_at: string
  follow_up_date: string | null
  follow_up_done: boolean
  contact_id: number | null
  deal_id: number | null
  /** Set on entries about a deal, so a contact's timeline can name the deal and link to it. */
  deal_name: string | null
  from_stage: string | null
  to_stage: string | null
  created_at: string
  added_by: string
  /** False for the entries the app wrote: they show no edit and no delete (DET-7). */
  editable: boolean
}

/** What an activity is about. It is chosen when it is logged and never changed (spec 1.2). */
export type About = { type: 'contact' | 'deal'; id: number }

/** What the form sends. `occurred_at` is left out when the time wasn't touched, so an edit doesn't shift the seconds. */
export type ActivityInput = {
  kind: string
  description: string
  occurred_at?: string
  follow_up_date: string | null
}

// Under the record's own key (`['contacts', 7, 'timeline']`), so deleting the record makes the page forget its timeline
// along with the rest (`forgets` in `api/queryClient.ts`). Otherwise it would be asked for again and answer 404.
export const activityKeys = {
  timeline: (about: About) => [`${about.type}s`, about.id, 'timeline'] as const,
}

const path = (about: About) => `/${about.type}s/${about.id}`

export function useTimeline(about: About) {
  return useQuery({
    queryKey: activityKeys.timeline(about),
    queryFn: () => api.get<TimelineEntry[]>(`${path(about)}/timeline`),
  })
}

export function useLogActivity(about: About) {
  return useMutation({
    mutationFn: (input: ActivityInput) => api.post<TimelineEntry>(`${path(about)}/activities`, input),
  })
}

export function useUpdateActivity(id: number) {
  return useMutation({ mutationFn: (input: ActivityInput) => api.patch<TimelineEntry>(`/activities/${id}`, input) })
}

/** The Done checkbox on a follow-up (DET-8). */
export function useSetFollowUpDone() {
  return useMutation({
    mutationFn: ({ id, done }: { id: number; done: boolean }) =>
      api.patch<TimelineEntry>(`/activities/${id}`, { follow_up_done: done }),
  })
}

export function useDeleteActivity() {
  return useMutation({ mutationFn: (id: number) => api.delete(`/activities/${id}`) })
}
