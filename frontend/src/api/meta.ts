import { useQuery } from '@tanstack/react-query'
import { createContext, createElement, useContext, type ReactNode } from 'react'
import { setTeamTimeZone } from '../lib/format'
import { api } from './client'

export type Stage = { key: string; name: string; usual_probability: number; open: boolean }
export type Meta = { today: string; now: string; time_zone: string; stages: Stage[] }

export const metaQueryKey = ['meta'] as const

/** The server owns today's date. The browser never reads its own clock for it. */
export function useMetaQuery() {
  return useQuery({
    queryKey: metaQueryKey,
    queryFn: () => api.get<Meta>('/meta'),
    // Late and overdue stay right when the app is left open overnight.
    refetchOnWindowFocus: 'always',
  })
}

const MetaContext = createContext<Meta | null>(null)

/** Gives every page below it a `Meta` that is always loaded. `AppShell` shows the loading and error states. */
export function MetaProvider({ meta, children }: { meta: Meta; children: ReactNode }) {
  // Before the pages below render, so that every time they show is in the team's zone.
  setTeamTimeZone(meta.time_zone)
  return createElement(MetaContext.Provider, { value: meta }, children)
}

export function useMeta(): Meta {
  const meta = useContext(MetaContext)
  if (!meta) throw new Error('useMeta needs a MetaProvider above it')
  return meta
}
