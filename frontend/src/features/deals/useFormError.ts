import { useState } from 'react'

/** A problem with the whole form, not one field. It is forgotten when the dialog is opened again. */
export function useFormError(open: boolean) {
  const [formError, setFormError] = useState<string | null>(null)
  const [wasOpen, setWasOpen] = useState(open)
  // Adjusted during the render, not in an effect, so the old message is never drawn in the new dialog.
  if (open !== wasOpen) {
    setWasOpen(open)
    if (open) setFormError(null)
  }
  return [formError, setFormError] as const
}
