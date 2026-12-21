import { z } from 'zod'
import type { DealInput } from './api'
import { STAGE_ORDER } from './stages'

const MAX_VALUE = 1_000_000_000

/** A whole number typed into a field, or null when it isn't one. */
function wholeNumber(text: string): number | null {
  const trimmed = text.trim()
  return /^-?\d+$/.test(trimmed) ? Number(trimmed) : null
}

/** Spec 1.2 and 2.7. The server checks the same rules, and stays the authority. */
export const dealSchema = z.object({
  name: z.string().trim().min(1, 'Enter a name.').max(140, 'Name can be up to 140 characters.'),
  // The selects give text. An empty choice is the "Choose ..." line.
  organization_id: z.string().min(1, 'Choose an organization.'),
  contact_id: z.string().min(1, 'Choose a main contact.'),
  stage: z.enum(STAGE_ORDER as [string, ...string[]], 'Choose a stage.'),
  value: z.string().superRefine((text, context) => {
    if (text.trim() === '') return context.addIssue({ code: 'custom', message: 'Enter a value of 0 or more.' })
    const number = wholeNumber(text)
    if (number === null) return context.addIssue({ code: 'custom', message: 'Enter a whole number of dollars.' })
    if (number < 0) return context.addIssue({ code: 'custom', message: 'Enter a value of 0 or more.' })
    if (number > MAX_VALUE)
      return context.addIssue({ code: 'custom', message: 'Value can be up to USD 1,000,000,000.' })
  }),
  probability: z.string().superRefine((text, context) => {
    const number = wholeNumber(text)
    if (number === null || number < 0 || number > 100)
      context.addIssue({ code: 'custom', message: 'Enter a probability from 0 to 100.' })
  }),
  close_date: z.string().regex(/^(\d{4}-\d{2}-\d{2})?$/, 'Enter a valid date.'),
})

export type DealFormValues = z.infer<typeof dealSchema>

export const emptyDeal: DealFormValues = {
  name: '',
  organization_id: '',
  contact_id: '',
  stage: 'new',
  value: '',
  probability: '5',
  close_date: '',
}

/** A blank close date is sent as nothing. */
export function toDealInput(values: DealFormValues): DealInput {
  return {
    name: values.name,
    organization_id: Number(values.organization_id),
    contact_id: Number(values.contact_id),
    stage: values.stage,
    value: Number(values.value),
    probability: Number(values.probability),
    close_date: values.close_date || null,
  }
}
