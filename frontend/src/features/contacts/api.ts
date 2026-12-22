import { useMutation, useQuery } from '@tanstack/react-query'
import { api } from '../../api/client'
import { forgets } from '../../api/queryClient'

export type Contact = {
  id: number
  organization_id: number
  organization_name: string
  name: string
  job_title: string | null
  email: string | null
  phone: string | null
  status: string
  created_at: string
  added_by: string
  updated_at: string
}

export type ContactDeal = {
  id: number
  name: string
  stage: string
  value: number
  probability: number
  close_date: string | null
}

export type ContactDetail = Contact & { deals: ContactDeal[] }

export type DealRef = { id: number; name: string }

export type ContactDeleteImpact = { activities: number; blocking_deals: DealRef[] }

/** What the form sends. Empty text is sent as null. */
export type ContactInput = {
  name: string
  organization_id: number
  job_title: string | null
  email: string | null
  phone: string | null
  status: string
}

export const contactKeys = {
  all: ['contacts'] as const,
  detail: (id: number) => ['contacts', id] as const,
  impact: (id: number) => ['contacts', id, 'delete-impact'] as const,
}

export function useContacts() {
  return useQuery({ queryKey: contactKeys.all, queryFn: () => api.get<Contact[]>('/contacts') })
}

export function useContact(id: number) {
  return useQuery({
    queryKey: contactKeys.detail(id),
    queryFn: () => api.get<ContactDetail>(`/contacts/${id}`),
    enabled: Number.isInteger(id),
  })
}

/** The activities that go, and the deals that stop the delete (RUL-3). */
export function useContactDeleteImpact(id: number | null) {
  return useQuery({
    queryKey: contactKeys.impact(id ?? 0),
    queryFn: () => api.get<ContactDeleteImpact>(`/contacts/${id}/delete-impact`),
    enabled: id !== null,
    gcTime: 0,
  })
}

export function useCreateContact() {
  return useMutation({ mutationFn: (input: ContactInput) => api.post<Contact>('/contacts', input) })
}

export function useUpdateContact(id: number) {
  return useMutation({ mutationFn: (input: ContactInput) => api.patch<Contact>(`/contacts/${id}`, input) })
}

export function useDeleteContact() {
  return useMutation({
    mutationFn: (id: number) => api.delete(`/contacts/${id}`),
    meta: forgets((id: number) => contactKeys.detail(id)),
  })
}
