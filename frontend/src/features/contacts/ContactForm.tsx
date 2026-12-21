import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { ApiError } from '../../api/client'
import { FormDialog } from '../../components/FormDialog'
import { SelectField, TextField } from '../../components/fields'
import { toast } from '../../lib/toast'
import { useOrganizations } from '../organizations/api'
import { useCreateContact, useUpdateContact, type Contact } from './api'
import { emptyContact, contactSchema, toContactInput, type ContactFormValues } from './schema'
import { STATUSES } from './status'

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Leave out to add a new contact. */
  contact?: Contact | null
  /** For a new contact, the organization to start with, such as the one whose page the button is on. */
  organizationId?: number
  onSaved?: (contact: Contact) => void
}

function valuesOf(contact?: Contact | null, organizationId?: number): ContactFormValues {
  if (contact) {
    return {
      name: contact.name,
      organization_id: String(contact.organization_id),
      job_title: contact.job_title ?? '',
      email: contact.email ?? '',
      phone: contact.phone ?? '',
      status: contact.status as ContactFormValues['status'],
    }
  }
  return { ...emptyContact, organization_id: organizationId ? String(organizationId) : '' }
}

/** Add and edit, in a dialog (TBL-9). Server refusals show next to their field. */
export function ContactForm({ open, onOpenChange, contact, organizationId, onSaved }: Props) {
  const editing = !!contact
  const create = useCreateContact()
  const update = useUpdateContact(contact?.id ?? 0)
  const { data: organizations } = useOrganizations()

  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors },
  } = useForm<ContactFormValues>({
    resolver: zodResolver(contactSchema),
    defaultValues: valuesOf(contact, organizationId),
  })

  // Start from the record's own values each time the dialog opens. The organizations arriving later
  // re-run it, so the chosen option is selected once its choices exist.
  const organizationsLoaded = !!organizations
  useEffect(() => {
    if (open) reset(valuesOf(contact, organizationId))
  }, [open, contact, organizationId, organizationsLoaded, reset])

  const mutation = editing ? update : create

  const submit = handleSubmit(async (values) => {
    try {
      const saved = await mutation.mutateAsync(toContactInput(values))
      toast.success(editing ? 'Contact saved.' : 'Contact added.')
      onOpenChange(false)
      onSaved?.(saved)
    } catch (error) {
      if (error instanceof ApiError && error.status === 422) {
        const fields = error.fieldErrors
        const known = Object.keys(fields).filter(
          (name): name is keyof ContactFormValues => name === 'organization_id' || name in emptyContact,
        )
        known.forEach((name) => setError(name, { message: fields[name] }))
        if (known.length > 0) return
      }
      if (error instanceof ApiError && error.status === 409) {
        // RUL-9: a main contact can't change organization. The text says which deals to change first.
        setError('organization_id', { message: error.detail })
        return
      }
      // A root error is cleared by the next save and by `reset` when the dialog opens again.
      setError('root', { message: error instanceof Error ? error.message : 'Something went wrong. Try again.' })
    }
  })

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={editing ? `Edit ${contact.name}` : 'Add contact'}
      description="Fields marked * are required."
      onSubmit={submit}
      pending={mutation.isPending}
      error={errors.root?.message}
    >
      <TextField label="Name" required autoComplete="off" error={errors.name?.message} {...register('name')} />
      <SelectField
        label="Organization"
        required
        error={errors.organization_id?.message}
        {...register('organization_id')}
      >
        <option value="">Choose an organization</option>
        {(organizations ?? []).map((organization) => (
          <option key={organization.id} value={organization.id}>
            {organization.name}
          </option>
        ))}
      </SelectField>
      <TextField label="Job title" autoComplete="off" error={errors.job_title?.message} {...register('job_title')} />
      <TextField label="Email" type="email" autoComplete="off" error={errors.email?.message} {...register('email')} />
      <div className="grid grid-cols-2 gap-4">
        <TextField label="Phone" type="tel" autoComplete="off" error={errors.phone?.message} {...register('phone')} />
        <SelectField label="Status" required error={errors.status?.message} {...register('status')}>
          {STATUSES.map((status) => (
            <option key={status.key} value={status.key}>
              {status.name}
            </option>
          ))}
        </SelectField>
      </div>
    </FormDialog>
  )
}
