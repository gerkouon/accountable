import { Plus } from 'lucide-react'
import { useCallback, useState } from 'react'
import { Link } from 'react-router'
import { Button } from '../../components/Button'
import { DataTable, RowLink, type Column } from '../../components/DataTable'
import { EmptyState } from '../../components/EmptyState'
import { PageHeader } from '../../components/PageHeader'
import { orderRank, useTableView } from '../../lib/table'
import { useContacts, type Contact } from './api'
import { ContactForm } from './ContactForm'
import { DeleteContact } from './DeleteContact'
import { StatusChip } from './StatusChip'
import { StatusFilter } from './StatusFilter'
import { STATUS_ORDER, statusInfo } from './status'

const DEFAULTS = { sort: 'name', dir: 'asc', status: 'all' } as const
const statusRank = orderRank(STATUS_ORDER)

function Dash() {
  return (
    <span aria-label="None" className="text-muted">
      –
    </span>
  )
}

const columns: Column<Contact>[] = [
  {
    id: 'name',
    header: 'Name',
    nowrap: true,
    sortValue: (row) => row.name,
    cell: (row) => <RowLink to={`/contacts/${row.id}`}>{row.name}</RowLink>,
  },
  {
    id: 'organization',
    header: 'Organization',
    sortValue: (row) => row.organization_name,
    cell: (row) => (
      <Link to={`/organizations/${row.organization_id}`} className="hover:underline">
        {row.organization_name}
      </Link>
    ),
  },
  { id: 'job_title', header: 'Job title', sortValue: (row) => row.job_title, cell: (row) => row.job_title ?? <Dash /> },
  {
    id: 'email',
    header: 'Email',
    sortValue: (row) => row.email,
    cell: (row) =>
      row.email ? (
        <a href={`mailto:${row.email}`} className="whitespace-nowrap text-link underline-offset-2 hover:underline">
          {row.email}
        </a>
      ) : (
        <Dash />
      ),
  },
  {
    id: 'phone',
    header: 'Phone',
    sortValue: (row) => row.phone,
    cell: (row) => (row.phone ? <span className="mono text-[13px] whitespace-nowrap">{row.phone}</span> : <Dash />),
  },
  {
    id: 'status',
    header: 'Status',
    sortValue: (row) => statusRank(row.status),
    cell: (row) => <StatusChip status={row.status} />,
  },
]

const searchText = (row: Contact) =>
  [row.name, row.organization_name, row.job_title, row.email, row.phone, statusInfo(row.status).name]
    .filter(Boolean)
    .join(' ')
const rowLabel = (row: Contact) => row.name
const getRowId = (row: Contact) => row.id
const rowHref = (row: Contact) => `/contacts/${row.id}`

export function ContactsPage() {
  const { data, isPending, error, refetch } = useContacts()
  const { view, setQuery, setSort, setStatus } = useTableView(DEFAULTS)
  const [adding, setAdding] = useState(false)
  const [editing, setEditing] = useState<Contact | null>(null)
  const [deleting, setDeleting] = useState<Contact | null>(null)

  const filter = useCallback((row: Contact) => view.status === 'all' || row.status === view.status, [view.status])

  return (
    <>
      <PageHeader
        title="Contacts"
        subtitle="The people we talk to."
        actions={
          <Button icon={<Plus size={18} aria-hidden="true" />} onClick={() => setAdding(true)}>
            Add contact
          </Button>
        }
      />
      <DataTable
        rows={data ?? []}
        columns={columns}
        getRowId={getRowId}
        noun={{ one: 'contact', many: 'contacts' }}
        searchText={searchText}
        query={view.q}
        onQueryChange={setQuery}
        sort={{ id: view.sort, dir: view.dir }}
        onSortChange={setSort}
        filter={filter}
        filterActive={view.status !== 'all'}
        onClearFilter={() => setStatus('all')}
        toolbar={data ? <StatusFilter contacts={data} value={view.status} onChange={setStatus} /> : null}
        rowHref={rowHref}
        rowLabel={rowLabel}
        onEdit={setEditing}
        onDelete={setDeleting}
        loading={isPending}
        error={error ? { message: error.message, onRetry: () => void refetch() } : null}
        empty={
          <EmptyState title="No contacts yet" action={<Button onClick={() => setAdding(true)}>Add contact</Button>}>
            Add your first one to start keeping track of the people you work with.
          </EmptyState>
        }
      />
      <ContactForm open={adding} onOpenChange={setAdding} />
      <ContactForm open={editing !== null} onOpenChange={(open) => !open && setEditing(null)} contact={editing} />
      <DeleteContact contact={deleting} onClose={() => setDeleting(null)} />
    </>
  )
}
