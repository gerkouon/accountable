import { useQuery } from '@tanstack/react-query'
import { api } from '../../api/client'

export type Found = {
  id: number
  name: string
  /** Contacts and deals say which organization they belong to. */
  organization_name?: string
}

/** `total` counts every match. `items` holds the first 5. */
export type Group = { total: number; items: Found[] }

export type SearchResults = { organizations: Group; contacts: Group; deals: Group }

/** What the server finds for `query`. Nothing is asked for a blank one. */
export function useSearch(query: string) {
  return useQuery({
    queryKey: ['search', query],
    queryFn: () => api.get<SearchResults>(`/search?q=${encodeURIComponent(query)}`),
    enabled: query !== '',
  })
}
