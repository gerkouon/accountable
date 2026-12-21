import { z } from 'zod'
import { isEmailAddress } from '../../lib/validation'
import type { ContactInput } from './api'

/** Spec 1.2 and 2.7. The server checks the same rules, and stays the authority. */
export const contactSchema = z.object({
  name: z.string().trim().min(1, 'Enter a name.').max(120, 'Name can be up to 120 characters.'),
  // The select gives text. An empty choice is the "Choose an organization" line.
  organization_id: z.string().min(1, 'Choose an organization.'),
  job_title: z.string().trim().max(80, 'Job title can be up to 80 characters.'),
  email: z
    .string()
    .trim()
    .refine((value) => value === '' || isEmailAddress(value), 'Enter a valid email address.'),
  phone: z.string().trim().max(40, 'Phone can be up to 40 characters.'),
  status: z.enum(['lead', 'qualified', 'customer'], 'Choose a status.'),
})

export type ContactFormValues = z.infer<typeof contactSchema>

export const emptyContact: ContactFormValues = {
  name: '',
  organization_id: '',
  job_title: '',
  email: '',
  phone: '',
  status: 'lead',
}

/** Empty text is saved as nothing. */
export function toContactInput(values: ContactFormValues): ContactInput {
  return {
    name: values.name,
    organization_id: Number(values.organization_id),
    job_title: values.job_title || null,
    email: values.email || null,
    phone: values.phone || null,
    status: values.status,
  }
}
