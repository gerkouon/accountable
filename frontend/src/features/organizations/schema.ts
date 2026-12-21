import { z } from 'zod'
import { isWebAddress } from '../../lib/validation'
import type { OrganizationInput } from './api'

/** Spec 1.2 and 2.7. The server checks the same rules, and stays the authority. */
export const organizationSchema = z.object({
  name: z.string().trim().min(1, 'Enter a name.').max(120, 'Name can be up to 120 characters.'),
  website: z
    .string()
    .trim()
    .refine((value) => value === '' || isWebAddress(value), 'Enter a valid web address.'),
  industry: z.string().trim().max(60, 'Industry can be up to 60 characters.'),
  notes: z.string().trim().max(5000, 'Notes can be up to 5,000 characters.'),
})

export type OrganizationFormValues = z.infer<typeof organizationSchema>

export const emptyOrganization: OrganizationFormValues = { name: '', website: '', industry: '', notes: '' }

/** Empty text is saved as nothing. */
export function toOrganizationInput(values: OrganizationFormValues): OrganizationInput {
  return {
    name: values.name,
    website: values.website || null,
    industry: values.industry || null,
    notes: values.notes || null,
  }
}
