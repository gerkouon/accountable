import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect, useMemo, useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link } from 'react-router'
import { ApiError } from '../../api/client'
import { useMeta } from '../../api/meta'
import { FormDialog } from '../../components/FormDialog'
import { DateField, SelectField, TextField } from '../../components/fields'
import { toast } from '../../lib/toast'
import { useContacts } from '../contacts/api'
import { useOrganizations } from '../organizations/api'
import { useCreateDeal, useUpdateDeal, type Deal } from './api'
import { dealSchema, emptyDeal, toDealInput, type DealFormValues } from './schema'
import { STAGES } from './stages'

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Leave out to add a new deal. */
  deal?: Deal | null
  /** For a new deal, the organization to start with, such as the one whose page the button is on. */
  organizationId?: number
  /** For a new deal, the stage to start at, such as the pipeline column whose plus button was pressed (PIP-6). */
  stage?: string
  onSaved?: (deal: Deal) => void
}

const FIELDS = Object.keys(emptyDeal) as (keyof DealFormValues)[]

/** Stage, probability and close date as the form fills them in (spec 2.5). `stages` comes from the server. */
function startValues(
  stages: { key: string; usual_probability: number; open: boolean }[],
  today: string,
  deal?: Deal | null,
  organizationId?: number,
  stage?: string,
): DealFormValues {
  if (deal) {
    return {
      name: deal.name,
      organization_id: String(deal.organization_id),
      contact_id: String(deal.contact_id),
      stage: deal.stage,
      value: String(deal.value),
      probability: String(deal.probability),
      close_date: deal.close_date ?? '',
    }
  }
  const start = stages.find((item) => item.key === stage) ?? stages[0]
  return {
    ...emptyDeal,
    organization_id: organizationId ? String(organizationId) : '',
    stage: start.key,
    probability: String(start.usual_probability),
    close_date: start.open ? '' : today,
  }
}

/** Add and edit, in a dialog (TBL-9). Server refusals show next to their field. */
export function DealForm({ open, onOpenChange, deal, organizationId, stage, onSaved }: Props) {
  const editing = !!deal
  const { today, stages } = useMeta()
  const create = useCreateDeal()
  const update = useUpdateDeal(deal?.id ?? 0)
  const { data: organizations } = useOrganizations()
  const { data: contacts } = useContacts()
  const [formError, setFormError] = useState<string | null>(null)

  const {
    register,
    handleSubmit,
    reset,
    setError,
    setValue,
    clearErrors,
    watch,
    formState: { errors },
  } = useForm<DealFormValues>({
    resolver: zodResolver(dealSchema),
    defaultValues: startValues(stages, today, deal, organizationId, stage),
  })

  // Start from the record's own values each time the dialog opens. The choices arriving later re-run it,
  // so the chosen options are selected once they exist.
  const choicesLoaded = !!organizations && !!contacts
  useEffect(() => {
    if (open) {
      reset(startValues(stages, today, deal, organizationId, stage))
      setFormError(null)
    }
  }, [open, deal, organizationId, stage, choicesLoaded, stages, today, reset])

  // The contact select lists only the chosen organization's contacts, and stays off until one is chosen.
  const chosenOrganization = watch('organization_id')
  const choices = useMemo(
    () => (contacts ?? []).filter((contact) => String(contact.organization_id) === chosenOrganization),
    [contacts, chosenOrganization],
  )
  const noContacts = !!chosenOrganization && !!contacts && choices.length === 0

  const mutation = editing ? update : create

  const submit = handleSubmit(async (values) => {
    setFormError(null)
    try {
      const saved = await mutation.mutateAsync(toDealInput(values))
      toast.success(editing ? 'Deal saved.' : 'Deal added.')
      onOpenChange(false)
      onSaved?.(saved)
    } catch (error) {
      if (error instanceof ApiError && error.status === 422) {
        const fields = error.fieldErrors
        const known = Object.keys(fields).filter((name): name is keyof DealFormValues => (FIELDS as string[]).includes(name))
        known.forEach((name) => setError(name, { message: fields[name] }))
        if (known.length > 0) return
      }
      setFormError(error instanceof Error ? error.message : 'Something went wrong. Try again.')
    }
  })

  const organization = register('organization_id', {
    // The contact worked at the old organization, so the choice starts again.
    onChange: () => {
      setValue('contact_id', '')
      clearErrors(['organization_id', 'contact_id'])
    },
  })
  const stageField = register('stage', {
    // The form fills in what the stage usually has, and the person can change it before saving.
    onChange: (event) => {
      const chosen = stages.find((item) => item.key === event.target.value)
      if (!chosen) return
      setValue('probability', String(chosen.usual_probability))
      if (!chosen.open) setValue('close_date', today)
      clearErrors(['probability', 'close_date'])
    },
  })

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={editing ? `Edit ${deal.name}` : 'Add deal'}
      description="Fields marked * are required."
      onSubmit={submit}
      pending={mutation.isPending}
      error={formError}
    >
      <TextField label="Name" required autoComplete="off" error={errors.name?.message} {...register('name')} />
      <SelectField label="Organization" required error={errors.organization_id?.message} {...organization}>
        <option value="">Choose an organization</option>
        {(organizations ?? []).map((item) => (
          <option key={item.id} value={item.id}>
            {item.name}
          </option>
        ))}
      </SelectField>
      <SelectField
        label="Main contact"
        required
        disabled={!chosenOrganization}
        error={errors.contact_id?.message}
        hint={
          noContacts ? (
            <>
              This organization has no contacts yet.{' '}
              <Link to={`/organizations/${chosenOrganization}`} className="text-link underline underline-offset-2">
                Add a contact first.
              </Link>
            </>
          ) : undefined
        }
        {...register('contact_id')}
      >
        <option value="">{chosenOrganization ? 'Choose a contact' : 'Choose an organization first'}</option>
        {choices.map((contact) => (
          <option key={contact.id} value={contact.id}>
            {contact.name}
          </option>
        ))}
      </SelectField>
      <div className="grid grid-cols-2 gap-4">
        <SelectField label="Stage" required error={errors.stage?.message} {...stageField}>
          {STAGES.map((item) => (
            <option key={item.key} value={item.key}>
              {item.name}
            </option>
          ))}
        </SelectField>
        <TextField
          label="Value (USD)"
          required
          type="number"
          inputMode="numeric"
          min={0}
          step={1}
          autoComplete="off"
          error={errors.value?.message}
          {...register('value')}
        />
      </div>
      <div className="grid grid-cols-2 gap-4">
        <TextField
          label="Probability (%)"
          required
          type="number"
          inputMode="numeric"
          min={0}
          max={100}
          step={1}
          autoComplete="off"
          error={errors.probability?.message}
          {...register('probability')}
        />
        <DateField label="Close date" error={errors.close_date?.message} {...register('close_date')} />
      </div>
    </FormDialog>
  )
}
