import { useMutation, useQuery } from '@tanstack/react-query'
import { api } from '../../api/client'
import { forgets } from '../../api/queryClient'

export type Organization = {
  id: number
  name: string
  website: string | null
  industry: string | null
  notes: string | null
  created_at: string
  added_by: string
  updated_at: string
  contact_count: number
  open_deal_count: number
}

export type OrganizationContact = {
  id: number
  name: string
  job_title: string | null
  email: string | null
  phone: string | null
  status: string
}

export type OrganizationDeal = {
  id: number
  name: string
  stage: string
  value: number
  probability: number
  close_date: string | null
  contact_id: number
  contact_name: string
}

export type OrganizationDetail = Organization & {
  contacts: OrganizationContact[]
  deals: OrganizationDeal[]
}

export type DeleteImpact = { contacts: number; deals: number; activities: number }

/** What the form sends. Empty text is sent as null. */
export type OrganizationInput = {
  name: string
  website: string | null
  industry: string | null
  notes: string | null
}

export const organizationKeys = {
  all: ['organizations'] as const,
  detail: (id: number) => ['organizations', id] as const,
  impact: (id: number) => ['organizations', id, 'delete-impact'] as const,
}

export function useOrganizations() {
  return useQuery({ queryKey: organizationKeys.all, queryFn: () => api.get<Organization[]>('/organizations') })
}

export function useOrganization(id: number) {
  // A bad address such as /organizations/abc never reaches the server: the page shows `not found` by itself.
  return useQuery({
    queryKey: organizationKeys.detail(id),
    queryFn: () => api.get<OrganizationDetail>(`/organizations/${id}`),
    enabled: Number.isInteger(id),
  })
}

/** The counts for the delete dialog. They come from the same plan that does the delete (RUL-1). */
export function useDeleteImpact(id: number | null) {
  return useQuery({
    queryKey: organizationKeys.impact(id ?? 0),
    queryFn: () => api.get<DeleteImpact>(`/organizations/${id}/delete-impact`),
    enabled: id !== null,
    // Always the numbers as they are now, never a remembered answer.
    gcTime: 0,
  })
}

export function useCreateOrganization() {
  return useMutation({ mutationFn: (input: OrganizationInput) => api.post<Organization>('/organizations', input) })
}

export function useUpdateOrganization(id: number) {
  return useMutation({
    mutationFn: (input: OrganizationInput) => api.patch<Organization>(`/organizations/${id}`, input),
  })
}

export function useDeleteOrganization() {
  return useMutation({
    mutationFn: (id: number) => api.delete(`/organizations/${id}`),
    // The record's own page and delete counts are not fetched again after it is gone.
    meta: forgets((id: number) => organizationKeys.detail(id)),
  })
}
