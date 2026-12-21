import { useWatch, type Control, type UseFormRegisterReturn } from 'react-hook-form'
import { Link } from 'react-router'
import { SelectField } from '../../components/fields'
import type { Contact } from '../contacts/api'
import type { DealFormValues } from './schema'

type Props = {
  control: Control<DealFormValues>
  registration: UseFormRegisterReturn<'contact_id'>
  /** Every contact, or nothing while they are still on their way. */
  contacts: Contact[] | undefined
  error?: string
}

/** RUL-9: lists only the chosen organization's contacts, and stays off until an organization is chosen. */
export function MainContactField({ control, registration, contacts, error }: Props) {
  const organizationId = useWatch({ control, name: 'organization_id' })
  const choices = (contacts ?? []).filter((contact) => String(contact.organization_id) === organizationId)
  const noContacts = !!organizationId && !!contacts && choices.length === 0

  return (
    <SelectField
      label="Main contact"
      required
      disabled={!organizationId}
      error={error}
      hint={noContacts ? <AddContactHint organizationId={organizationId} /> : undefined}
      {...registration}
    >
      <option value="">{organizationId ? 'Choose a contact' : 'Choose an organization first'}</option>
      {choices.map((contact) => (
        <option key={contact.id} value={contact.id}>
          {contact.name}
        </option>
      ))}
    </SelectField>
  )
}

function AddContactHint({ organizationId }: { organizationId: string }) {
  return (
    <>
      This organization has no contacts yet.{' '}
      <Link to={`/organizations/${organizationId}`} className="text-link underline underline-offset-2">
        Add a contact first.
      </Link>
    </>
  )
}
