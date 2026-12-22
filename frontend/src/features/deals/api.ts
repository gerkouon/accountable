import { useMutation, useQuery } from '@tanstack/react-query'
import { api } from '../../api/client'
import { forgets } from '../../api/queryClient'

export type Deal = {
  id: number
  organization_id: number
  organization_name: string
  contact_id: number
  contact_name: string
  name: string
  stage: string
  value: number
  probability: number
  close_date: string | null
  position: number
  created_at: string
  added_by: string
  updated_at: string
}

export type DealDeleteImpact = { activities: number }

/** What the form sends. The form shows the probability and the close date, so both are sent as shown. */
export type DealInput = {
  name: string
  organization_id: number
  contact_id: number
  stage: string
  value: number
  probability: number
  close_date: string | null
}

export const dealKeys = {
  all: ['deals'] as const,
  detail: (id: number) => ['deals', id] as const,
  impact: (id: number) => ['deals', id, 'delete-impact'] as const,
}

export function useDeals() {
  return useQuery({ queryKey: dealKeys.all, queryFn: () => api.get<Deal[]>('/deals') })
}

export function useDeal(id: number) {
  return useQuery({
    queryKey: dealKeys.detail(id),
    queryFn: () => api.get<Deal>(`/deals/${id}`),
    enabled: Number.isInteger(id),
  })
}

/** The activities and stage moves that go with a deal (RUL-2). */
export function useDealDeleteImpact(id: number | null) {
  return useQuery({
    queryKey: dealKeys.impact(id ?? 0),
    queryFn: () => api.get<DealDeleteImpact>(`/deals/${id}/delete-impact`),
    enabled: id !== null,
    gcTime: 0,
  })
}

export function useCreateDeal() {
  return useMutation({ mutationFn: (input: DealInput) => api.post<Deal>('/deals', input) })
}

export function useUpdateDeal(id: number) {
  return useMutation({ mutationFn: (input: DealInput) => api.patch<Deal>(`/deals/${id}`, input) })
}

export function useDeleteDeal() {
  return useMutation({
    mutationFn: (id: number) => api.delete(`/deals/${id}`),
    meta: forgets((id: number) => dealKeys.detail(id)),
  })
}
