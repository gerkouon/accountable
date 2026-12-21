import { Plus } from 'lucide-react'
import { useState } from 'react'
import { ApiError } from '../../api/client'
import { Button } from '../../components/Button'
import { ConfirmDelete } from '../../components/ConfirmDelete'
import { DataTable, RowLink, type Column } from '../../components/DataTable'
import { EmptyState } from '../../components/EmptyState'
import { PageHeader } from '../../components/PageHeader'
import { countsSentence } from '../../lib/format'
import { toast } from '../../lib/toast'
import { useTableView } from '../../lib/table'
import { useDeleteImpact, useDeleteOrganization, useOrganizations, type Organization } from './api'
import { OrganizationForm } from './OrganizationForm'
import { WebsiteLink } from './WebsiteLink'

const DEFAULTS = { sort: 'name', dir: 'asc' } as const

const columns: Column<Organization>[] = [
  {
    id: 'name',
    header: 'Name',
    sortValue: (row) => row.name,
    cell: (row) => <RowLink to={`/organizations/${row.id}`}>{row.name}</RowLink>,
    width: '28%',
  },
  { id: 'industry', header: 'Industry', sortValue: (row) => row.industry, cell: (row) => row.industry ?? <Dash /> },
  {
    id: 'website',
    header: 'Website',
    sortValue: (row) => row.website,
    cell: (row) => (row.website ? <WebsiteLink website={row.website} /> : <Dash />),
  },
  {
    id: 'contacts',
    header: 'Contacts',
    sortValue: (row) => row.contact_count,
    cell: (row) => <span className="mono">{row.contact_count}</span>,
    align: 'right',
    width: '10%',
  },
  {
    id: 'open_deals',
    header: 'Open deals',
    sortValue: (row) => row.open_deal_count,
    cell: (row) => <span className="mono">{row.open_deal_count}</span>,
    align: 'right',
    width: '11%',
  },
]

function Dash() {
  return (
    <span aria-label="None" className="text-muted">
      –
    </span>
  )
}

const searchText = (row: Organization) => [row.name, row.industry, row.website].filter(Boolean).join(' ')
const rowLabel = (row: Organization) => row.name
const getRowId = (row: Organization) => row.id
const rowHref = (row: Organization) => `/organizations/${row.id}`

export function OrganizationsPage() {
  const { data, isPending, error, refetch } = useOrganizations()
  const { view, setQuery, setSort } = useTableView(DEFAULTS)
  const [adding, setAdding] = useState(false)
  const [editing, setEditing] = useState<Organization | null>(null)
  const [deleting, setDeleting] = useState<Organization | null>(null)

  return (
    <>
      <PageHeader
        title="Organizations"
        subtitle="The companies we do business with."
        actions={
          <Button icon={<Plus size={18} aria-hidden="true" />} onClick={() => setAdding(true)}>
            Add organization
          </Button>
        }
      />
      <DataTable
        rows={data ?? []}
        columns={columns}
        getRowId={getRowId}
        noun={{ one: 'organization', many: 'organizations' }}
        searchText={searchText}
        query={view.q}
        onQueryChange={setQuery}
        sort={{ id: view.sort, dir: view.dir }}
        onSortChange={setSort}
        rowHref={rowHref}
        rowLabel={rowLabel}
        onEdit={setEditing}
        onDelete={setDeleting}
        loading={isPending}
        error={error ? { message: error.message, onRetry: () => void refetch() } : null}
        empty={
          <EmptyState
            title="No organizations yet"
            action={<Button onClick={() => setAdding(true)}>Add organization</Button>}
          >
            Add your first one to start tracking who you work with.
          </EmptyState>
        }
      />
      <OrganizationForm open={adding} onOpenChange={setAdding} />
      <OrganizationForm
        open={editing !== null}
        onOpenChange={(open) => !open && setEditing(null)}
        organization={editing}
      />
      <DeleteOrganization organization={deleting} onClose={() => setDeleting(null)} />
    </>
  )
}

/** The delete dialog says what else goes with the organization (RUL-1), then deletes it. */
export function DeleteOrganization({
  organization,
  onClose,
  onDeleted,
}: {
  organization: Organization | null
  onClose: () => void
  onDeleted?: () => void
}) {
  const impact = useDeleteImpact(organization?.id ?? null)
  const remove = useDeleteOrganization()
  const [failure, setFailure] = useState<string | null>(null)

  const sentence = impact.data ? countsSentence(impact.data) : ''

  return (
    <ConfirmDelete
      open={organization !== null}
      onOpenChange={(open) => {
        if (!open) {
          setFailure(null)
          onClose()
        }
      }}
      title={`Delete ${organization?.name ?? ''}?`}
      loading={impact.isPending && organization !== null}
      consequence={
        impact.isError
          ? impact.error.message
          : sentence
            ? `${sentence} will also be deleted. This can't be undone.`
            : "This can't be undone."
      }
      pending={remove.isPending}
      error={failure}
      onConfirm={async () => {
        if (!organization) return
        setFailure(null)
        try {
          await remove.mutateAsync(organization.id)
          toast.success('Organization deleted.')
          onClose()
          onDeleted?.()
        } catch (error) {
          setFailure(error instanceof ApiError ? error.detail : 'The organization could not be deleted. Try again.')
        }
      }}
    />
  )
}
