import { useState } from 'react'
import { ApiError } from '../../api/client'
import { ConfirmDelete } from '../../components/ConfirmDelete'
import { countsSentence } from '../../lib/format'
import { toast } from '../../lib/toast'
import { useDealDeleteImpact, useDeleteDeal, type Deal } from './api'

type Props = {
  deal: Deal | null
  onClose: () => void
  onDeleted?: () => void
}

/** The delete dialog for a deal. It says first how many activities and stage moves go with it (RUL-2). */
export function DeleteDeal({ deal, onClose, onDeleted }: Props) {
  const impact = useDealDeleteImpact(deal?.id ?? null)
  const remove = useDeleteDeal()
  const [failure, setFailure] = useState<string | null>(null)

  const alongside = impact.data ? countsSentence({ activities: impact.data.activities }) : ''

  return (
    <ConfirmDelete
      open={deal !== null}
      onOpenChange={(open) => {
        if (!open) {
          setFailure(null)
          onClose()
        }
      }}
      title={`Delete ${deal?.name ?? ''}?`}
      loading={impact.isPending && deal !== null}
      consequence={
        impact.isError
          ? impact.error.message
          : alongside
            ? `${alongside} will also be deleted. This can't be undone.`
            : "This can't be undone."
      }
      pending={remove.isPending}
      error={failure}
      onConfirm={async () => {
        if (!deal) return
        setFailure(null)
        try {
          await remove.mutateAsync(deal.id)
          toast.success('Deal deleted.')
          onClose()
          onDeleted?.()
        } catch (error) {
          setFailure(error instanceof ApiError ? error.detail : 'The deal could not be deleted. Try again.')
        }
      }}
    />
  )
}
