import { Dialog } from 'radix-ui'
import type { FormEventHandler, ReactNode } from 'react'
import { Button } from './Button'
import { useReturnFocus } from './useReturnFocus'

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  /** Read out by screen readers after the title. Visible when given. */
  description?: string
  onSubmit: FormEventHandler<HTMLFormElement>
  submitLabel?: string
  pending?: boolean
  /** A problem that doesn't belong to one field, such as the server being unreachable. */
  error?: string | null
  children: ReactNode
}

/**
 * Add and edit happen in a dialog, and the person stays on the same page (TBL-9). It is 520 px wide on a
 * 40% Midnight backdrop, holds focus, and closes with Escape. Cancel is on the left, Save on the right.
 */
export function FormDialog({
  open,
  onOpenChange,
  title,
  description,
  onSubmit,
  submitLabel = 'Save',
  pending,
  error,
  children,
}: Props) {
  const returnFocus = useReturnFocus()
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-backdrop" />
        <Dialog.Content
          {...returnFocus}
          className="fixed top-1/2 left-1/2 z-50 max-h-[calc(100vh-48px)] w-[520px] max-w-[calc(100vw-32px)] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-panel bg-panel p-6 shadow-lift"
        >
          <Dialog.Title className="type-panel-title">{title}</Dialog.Title>
          {description ? (
            <Dialog.Description className="mt-1 text-muted">{description}</Dialog.Description>
          ) : (
            <Dialog.Description className="sr-only">{title}</Dialog.Description>
          )}
          <form onSubmit={onSubmit} noValidate className="mt-5 grid gap-4">
            {children}
            {error ? (
              <p
                role="alert"
                className="rounded-input bg-tint-raspberry px-3 py-2.5 text-[13px] leading-[18px] font-medium"
              >
                {error}
              </p>
            ) : null}
            <div className="mt-2 flex justify-end gap-3">
              <Button variant="quiet" onClick={() => onOpenChange(false)} disabled={pending}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" disabled={pending}>
                {pending ? 'Saving…' : submitLabel}
              </Button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
