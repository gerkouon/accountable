import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useMemo, useRef } from 'react'
import { api } from '../../api/client'
import { useMeta } from '../../api/meta'
import { formatDate } from '../../lib/format'
import { toast } from '../../lib/toast'
import { dealKeys, type Deal } from '../deals/api'
import { applyMove, moveMessage, type Move } from './pipeline'

type MoveResult = {
  deal: Deal
  stage_changed: boolean
  close_date_set: boolean
  became_customer: boolean
  contact_name: string
}

/**
 * Drop a card (PIP-3). The board changes at once, from the cached list. The move is sent to the server one at a time, in the order of
 * the drops, so a quick second drop can't overtake the first. If the server refuses, the card goes back (PIP-7). If it answers, a toast
 * says what it did on its own (PIP-8), and every query is refreshed with the server's own numbers.
 */
export function useMoveDeal() {
  const queryClient = useQueryClient()
  const { today, stages } = useMeta()
  const sending = useRef<Promise<unknown>>(Promise.resolve())

  const rules = useMemo(
    () => ({
      usualProbability: (key: string) => stages.find((stage) => stage.key === key)?.usual_probability ?? 0,
      isClosed: (key: string) => stages.find((stage) => stage.key === key)?.open === false,
      today,
    }),
    [stages, today],
  )

  return useMutation({
    mutationFn: (move: Move) => {
      const send = sending.current.then(() =>
        api.post<MoveResult>(`/deals/${move.id}/move`, { stage: move.stage, index: move.index }),
      )
      sending.current = send.catch(() => undefined)
      return send
    },
    onMutate: async (move) => {
      // A refresh that is already on its way would draw the old order over the drop.
      await queryClient.cancelQueries({ queryKey: dealKeys.all, exact: true })
      const previous = queryClient.getQueryData<Deal[]>(dealKeys.all)
      if (previous) queryClient.setQueryData(dealKeys.all, applyMove(previous, move, rules))
      return { previous }
    },
    onError: (_error, _move, context) => {
      if (context?.previous) queryClient.setQueryData(dealKeys.all, context.previous)
      toast.error('The move did not go through. The card is back where it was.')
      void queryClient.invalidateQueries({ queryKey: dealKeys.all, exact: true })
    },
    onSuccess: (result, move) => {
      const name = stages.find((stage) => stage.key === move.stage)?.name ?? move.stage
      const message = moveMessage(name, result, formatDate)
      if (message) toast.success(message)
    },
  })
}
