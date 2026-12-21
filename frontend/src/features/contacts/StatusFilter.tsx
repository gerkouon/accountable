import { SegmentedControl } from '../../components/SegmentedControl'
import type { Contact } from './api'
import { STATUSES } from './status'

export type StatusChoice = 'all' | 'lead' | 'qualified' | 'customer'

function Count({ value }: { value: number }) {
  return <span className="mono text-[12px] opacity-count">{value}</span>
}

/** TBL-7: All, Lead, Qualified and Customer, with how many contacts each has. */
export function StatusFilter({
  contacts,
  value,
  onChange,
}: {
  contacts: Contact[]
  value: string
  onChange: (value: StatusChoice) => void
}) {
  const countOf = (status: string) => contacts.filter((contact) => contact.status === status).length
  return (
    <SegmentedControl<StatusChoice>
      label="Filter by status"
      value={(value as StatusChoice) || 'all'}
      onChange={onChange}
      segments={[
        {
          value: 'all',
          label: (
            <>
              All <Count value={contacts.length} />
            </>
          ),
        },
        ...STATUSES.map((status) => ({
          value: status.key as StatusChoice,
          label: (
            <>
              {status.name} <Count value={countOf(status.key)} />
            </>
          ),
        })),
      ]}
    />
  )
}
