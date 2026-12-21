import { Dialog } from 'radix-ui'
import type { ReactNode } from 'react'
import { Button } from './Button'
import { LoadingBlock, Skeleton } from './Skeleton'
import { useReturnFocus } from './useReturnFocus'

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** `Delete Harbour Logistics?` */
  title: string
  /** What else is deleted, or `This can't be undone.` Shown as given. */
  consequence?: ReactNode
  /** The counts are still being fetched. */
  loading?: boolean
  /** RUL-3: the delete is refused. The text names the deals, and there is no delete button. */
  blocked?: ReactNode
  pending?: boolean
  error?: string | null
  onConfirm: () => void
}

/** Deleting asks first, and says what will happen to the records linked to this one (RUL-1 to RUL-3). */
export function ConfirmDelete({
  open,
  onOpenChange,
  title,
  consequence,
  loading,
  blocked,
  pending,
  error,
  onConfirm,
}: Props) {
  const returnFocus = useReturnFocus()
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-backdrop" />
        <Dialog.Content
          {...returnFocus}
          className="fixed top-1/2 left-1/2 z-50 w-[520px] max-w-[calc(100vw-32px)] -translate-x-1/2 -translate-y-1/2 rounded-panel bg-panel p-6 shadow-lift"
        >
          <Dialog.Title className="type-panel-title">{title}</Dialog.Title>
          <Dialog.Description asChild>
            <div className="mt-2 text-muted">
              {loading ? (
                <LoadingBlock label="Checking what will be deleted" className="grid gap-2">
                  <Skeleton className="h-4 w-4/5" />
                  <Skeleton className="h-4 w-2/5" />
                </LoadingBlock>
              ) : blocked ? (
                <p>{blocked}</p>
              ) : (
                <p>{consequence}</p>
              )}
            </div>
          </Dialog.Description>
          {error ? (
            <p
              role="alert"
              className="mt-4 rounded-input bg-tint-raspberry px-3 py-2.5 text-[13px] leading-[18px] font-medium text-ink"
            >
              {error}
            </p>
          ) : null}
          <div className="mt-6 flex justify-end gap-3">
            <Button variant="quiet" onClick={() => onOpenChange(false)} disabled={pending}>
              {blocked ? 'Close' : 'Cancel'}
            </Button>
            {blocked ? null : (
              <Button variant="danger" onClick={onConfirm} disabled={loading || pending}>
                {pending ? 'Deleting…' : 'Delete'}
              </Button>
            )}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
