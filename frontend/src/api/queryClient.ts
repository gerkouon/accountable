import { MutationCache, QueryClient, partialMatchKey, type QueryKey } from '@tanstack/react-query'

type KeysOf = (variables: unknown) => QueryKey

/**
 * For a mutation that deletes a record: the queries that belong to that record. They are not
 * refreshed afterwards, because the server would answer 404 and the page would log an error
 * while it is on its way back to the table.
 */
export function forgets<V>(keysFor: (variables: V) => QueryKey): { forgets: KeysOf } {
  return { forgets: keysFor as KeysOf }
}

/**
 * Any successful change refreshes every query (spec 2.5). It is set once here,
 * so no hook has to remember it, and the dashboard is always right the next time it opens.
 */
export function createQueryClient(): QueryClient {
  const client: QueryClient = new QueryClient({
    defaultOptions: {
      // The server is on the same computer, so a failed request is not worth retrying.
      queries: { retry: false },
    },
    mutationCache: new MutationCache({
      onSuccess: (_data, variables, _context, mutation) => {
        const gone = (mutation.meta?.forgets as KeysOf | undefined)?.(variables)
        void client.invalidateQueries({
          predicate: (query) => !gone || !partialMatchKey(query.queryKey, gone),
        })
      },
    }),
  })
  return client
}

export const queryClient = createQueryClient()
