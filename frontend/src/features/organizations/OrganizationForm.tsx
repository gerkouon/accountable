import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect, useId } from 'react'
import { useForm } from 'react-hook-form'
import { ApiError } from '../../api/client'
import { FormDialog } from '../../components/FormDialog'
import { TextArea, TextField } from '../../components/fields'
import { toast } from '../../lib/toast'
import { useCreateOrganization, useOrganizations, useUpdateOrganization, type Organization } from './api'
import { emptyOrganization, organizationSchema, toOrganizationInput, type OrganizationFormValues } from './schema'

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Leave out to add a new organization. */
  organization?: Organization | null
  onSaved?: (organization: Organization) => void
}

function valuesOf(organization?: Organization | null): OrganizationFormValues {
  return organization
    ? {
        name: organization.name,
        website: organization.website ?? '',
        industry: organization.industry ?? '',
        notes: organization.notes ?? '',
      }
    : emptyOrganization
}

/** Add and edit, in a dialog (TBL-9). Server problems show next to their field. */
export function OrganizationForm({ open, onOpenChange, organization, onSaved }: Props) {
  const editing = !!organization
  const create = useCreateOrganization()
  const update = useUpdateOrganization(organization?.id ?? 0)
  const { data: all } = useOrganizations()
  const listId = useId()

  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors },
  } = useForm<OrganizationFormValues>({
    resolver: zodResolver(organizationSchema),
    defaultValues: valuesOf(organization),
  })

  // Start from the record's own values each time the dialog opens.
  useEffect(() => {
    if (open) reset(valuesOf(organization))
  }, [open, organization, reset])

  // The form suggests industries already in use (spec 1.2).
  const industries = [
    ...new Set((all ?? []).map((item) => item.industry).filter((value): value is string => !!value)),
  ].sort((a, b) => a.localeCompare(b))

  const mutation = editing ? update : create

  const submit = handleSubmit(async (values) => {
    try {
      const saved = await mutation.mutateAsync(toOrganizationInput(values))
      toast.success(editing ? 'Organization saved.' : 'Organization added.')
      onOpenChange(false)
      onSaved?.(saved)
    } catch (error) {
      if (error instanceof ApiError && error.status === 422) {
        const fields = error.fieldErrors
        const known = Object.keys(fields).filter(
          (name): name is keyof OrganizationFormValues => name in emptyOrganization,
        )
        known.forEach((name) => setError(name, { message: fields[name] }))
        if (known.length > 0) return
      }
      // A root error is cleared by the next save and by `reset` when the dialog opens again.
      setError('root', { message: error instanceof Error ? error.message : 'Something went wrong. Try again.' })
    }
  })

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={editing ? `Edit ${organization.name}` : 'Add organization'}
      description="Fields marked * are required."
      onSubmit={submit}
      pending={mutation.isPending}
      error={errors.root?.message}
    >
      <TextField label="Name" required autoComplete="off" error={errors.name?.message} {...register('name')} />
      <TextField
        label="Website"
        placeholder="example.com"
        autoComplete="off"
        error={errors.website?.message}
        {...register('website')}
      />
      <TextField
        label="Industry"
        list={listId}
        autoComplete="off"
        error={errors.industry?.message}
        {...register('industry')}
      />
      <datalist id={listId}>
        {industries.map((industry) => (
          <option key={industry} value={industry} />
        ))}
      </datalist>
      <TextArea label="Notes" rows={4} error={errors.notes?.message} {...register('notes')} />
    </FormDialog>
  )
}
