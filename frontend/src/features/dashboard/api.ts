import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { api } from '../../api/client'
import type { EntryKind } from '../activities/api'

export type Months = 3 | 6 | 12

export type Tiles = {
  open_value: number
  open_count: number
  expected_revenue: number
  won_value: number
  won_count: number
  overdue_follow_ups: number
  late_deals: number
}

export type MonthFigures = { month: string; revenue: number; deals: number }
export type PipelineRow = { stage: string; name: string; deals: number; value: number; expected: number }
export type FunnelRow = { stage: string; name: string; deals: number; value: number; carried_on: number | null }

type About = {
  id: number
  kind: EntryKind
  description: string
  contact_id: number | null
  deal_id: number | null
  /** The deal's name, or the contact's name when the entry is on a contact. */
  subject: string
  organization: string
  created_at: string
  added_by: string
}

export type FollowUp = About & { follow_up_date: string }
export type RecentEntry = About & { occurred_at: string }

export type Dashboard = {
  months: Months
  tiles: Tiles
  by_month: MonthFigures[]
  pipeline: PipelineRow[]
  funnel: FunnelRow[]
  lost: { deals: number; value: number }
  followups: FollowUp[]
  recent: RecentEntry[]
}

export const dashboardKey = (months: Months) => ['dashboard', months] as const

/** Every figure comes from the server (DSH-8). The previous window stays on screen while the next one loads. */
export function useDashboard(months: Months) {
  return useQuery({
    queryKey: dashboardKey(months),
    queryFn: () => api.get<Dashboard>(`/dashboard?months=${months}`),
    placeholderData: keepPreviousData,
  })
}

/** Where an entry's subject lives: its deal, or its contact. */
export const aboutPath = (entry: { deal_id: number | null; contact_id: number | null }) =>
  entry.deal_id !== null ? `/deals/${entry.deal_id}` : `/contacts/${entry.contact_id}`
