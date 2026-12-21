import { MutationObserver, QueryObserver } from '@tanstack/react-query'
import { describe, expect, it, vi } from 'vitest'
import { createQueryClient, forgets } from './queryClient'

function watch(client: ReturnType<typeof createQueryClient>, queryKey: unknown[]) {
  const queryFn = vi.fn(async () => ({ queryKey }))
  const unsubscribe = new QueryObserver(client, { queryKey, queryFn }).subscribe(() => {})
  return { queryFn, unsubscribe }
}

describe('api/queryClient', () => {
  it('DSH-8 a successful change refreshes every query on screen', async () => {
    const client = createQueryClient()
    const list = watch(client, ['things'])
    const detail = watch(client, ['things', 1])
    await vi.waitFor(() => expect(list.queryFn).toHaveBeenCalledTimes(1))
    await vi.waitFor(() => expect(detail.queryFn).toHaveBeenCalledTimes(1))

    await new MutationObserver(client, { mutationFn: async () => 'saved' }).mutate()

    await vi.waitFor(() => expect(list.queryFn).toHaveBeenCalledTimes(2))
    await vi.waitFor(() => expect(detail.queryFn).toHaveBeenCalledTimes(2))
    list.unsubscribe()
    detail.unsubscribe()
  })

  it('RUL-1 a delete refreshes everything except the record that is gone', async () => {
    const client = createQueryClient()
    const list = watch(client, ['things'])
    const other = watch(client, ['things', 2])
    const gone = watch(client, ['things', 1])
    const goneImpact = watch(client, ['things', 1, 'delete-impact'])
    await vi.waitFor(() => expect(gone.queryFn).toHaveBeenCalledTimes(1))
    await vi.waitFor(() => expect(goneImpact.queryFn).toHaveBeenCalledTimes(1))

    await new MutationObserver<undefined, Error, number>(client, {
      mutationFn: async () => undefined,
      meta: forgets((id: number) => ['things', id]),
    }).mutate(1)

    await vi.waitFor(() => expect(list.queryFn).toHaveBeenCalledTimes(2))
    await vi.waitFor(() => expect(other.queryFn).toHaveBeenCalledTimes(2))
    expect(gone.queryFn).toHaveBeenCalledTimes(1)
    expect(goneImpact.queryFn).toHaveBeenCalledTimes(1)
    for (const item of [list, other, gone, goneImpact]) item.unsubscribe()
  })
})
