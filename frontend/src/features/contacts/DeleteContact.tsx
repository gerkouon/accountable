import { useState } from 'react'
import { ApiError } from '../../api/client'
import { ConfirmDelete } from '../../components/ConfirmDelete'
import { countsSentence } from '../../lib/format'
import { toast } from '../../lib/toast'
import { useContactDeleteImpact, useDeleteContact, type Contact } from './api'
import { blockedDeleteText } from './blocked'

type Props = {
  contact: Contact | null
  onClose: () => void
  onDeleted?: () => void
}

/**
 * The delete dialog for a contact. A main contact can't be deleted, so the dialog says so and names
 * the deals (RUL-3). Anyone else is deleted with their activities, and the dialog gives the count first.
 */
export function DeleteContact({ contact, onClose, onDeleted }: Props) {
  const impact = useContactDeleteImpact(contact?.id ?? null)
  const remove = useDeleteContact()
  const [failure, setFailure] = useState<string | null>(null)

  const blocking = impact.data?.blocking_deals ?? []
  const alongside = impact.data ? countsSentence({ activities: impact.data.activities }) : ''

  return (
    <ConfirmDelete
      open={contact !== null}
      onOpenChange={(open) => {
        if (!open) {
          setFailure(null)
          onClose()
        }
      }}
      title={`Delete ${contact?.name ?? ''}?`}
      loading={impact.isPending && contact !== null}
      blocked={contact && blocking.length > 0 ? blockedDeleteText(contact.name, blocking) : undefined}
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
        if (!contact) return
        setFailure(null)
        try {
          await remove.mutateAsync(contact.id)
          toast.success('Contact deleted.')
          onClose()
          onDeleted?.()
        } catch (error) {
          setFailure(error instanceof ApiError ? error.detail : 'The contact could not be deleted. Try again.')
        }
      }}
    />
  )
}
