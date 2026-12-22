import { useQuery } from '@tanstack/react-query'
import { api } from '../../api/client'

export type Me = { email: string; name: string; initials: string }

/** The person signed in, as the server names them (AUTH-7). It doesn't change while they are signed in. */
export function useMe() {
  return useQuery({ queryKey: ['me'], queryFn: () => api.get<Me>('/me'), staleTime: Infinity })
}
