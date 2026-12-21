import { Plus } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { useMeta } from '../../api/meta'
import { Button } from '../../components/Button'
import { DataTable, RowLink, type Column } from '../../components/DataTable'
import { EmptyState } from '../../components/EmptyState'
import { Money } from '../../components/Money'
import { PageHeader } from '../../components/PageHeader'
import { isLate } from '../../lib/dates'
import { formatDate } from '../../lib/format'
import { orderRank, useTableView } from '../../lib/table'
import { useDeals, type Deal } from './api'
import { DealForm } from './DealForm'
import { DeleteDeal } from './DeleteDeal'
import { LateChip } from './LateChip'
import { StageChip } from './StageChip'
import { STAGE_ORDER, isOpenStage, stageName } from './stages'

const DEFAULTS = { sort: 'close_date', dir: 'asc' } as const
const stageRank = orderRank(STAGE_ORDER)

function Dash() {
  return (
    <span aria-label="None" className="text-muted">
      –
    </span>
  )
}

/** The close date, with the Late chip beside it for an open deal that is past it (TBL-8). */
export function CloseDate({ deal, today }: { deal: Pick<Deal, 'stage' | 'close_date'>; today: string }) {
  if (!deal.close_date) return <Dash />
  const late = isLate(isOpenStage(deal.stage), deal.close_date, today)
  return (
    <span className="inline-flex items-center gap-2 whitespace-nowrap">
      <span className={late ? 'font-semibold text-alert' : undefined}>{formatDate(deal.close_date)}</span>
      {late ? <LateChip /> : null}
    </span>
  )
}

const getRowId = (row: Deal) => row.id
const rowHref = (row: Deal) => `/deals/${row.id}`
const rowLabel = (row: Deal) => row.name
// TBL-2: the organization and the contact are searchable on a deal.
const searchText = (row: Deal) =>
  [
    row.name,
    row.organization_name,
    row.contact_name,
    stageName(row.stage),
    row.close_date ? formatDate(row.close_date) : '',
  ].join(' ')

export function DealsPage() {
  const { today } = useMeta()
  const { data, isPending, error, refetch } = useDeals()
  const { view, setQuery, setSort } = useTableView(DEFAULTS)
  const [adding, setAdding] = useState(false)
  const [editing, setEditing] = useState<Deal | null>(null)
  const [deleting, setDeleting] = useState<Deal | null>(null)

  const columns: Column<Deal>[] = [
    {
      id: 'name',
      header: 'Name',
      sortValue: (row) => row.name,
      cell: (row) => <RowLink to={rowHref(row)}>{row.name}</RowLink>,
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
    {
      id: 'contact',
      header: 'Main contact',
      nowrap: true,
      sortValue: (row) => row.contact_name,
      cell: (row) => (
        <Link to={`/contacts/${row.contact_id}`} className="hover:underline">
          {row.contact_name}
        </Link>
      ),
    },
    {
      id: 'stage',
      header: 'Stage',
      sortValue: (row) => stageRank(row.stage),
      cell: (row) => <StageChip stage={row.stage} />,
    },
    {
      id: 'value',
      header: 'Value',
      align: 'right',
      sortValue: (row) => row.value,
      cell: (row) => <Money value={row.value} />,
    },
    {
      id: 'probability',
      header: 'Probability',
      align: 'right',
      sortValue: (row) => row.probability,
      cell: (row) => <span className="mono text-[13px]">{row.probability}%</span>,
    },
    {
      id: 'close_date',
      header: 'Close date',
      sortValue: (row) => row.close_date,
      cell: (row) => <CloseDate deal={row} today={today} />,
    },
  ]

  return (
    <>
      <PageHeader
        title="Deals"
        subtitle="The potential sales."
        actions={
          <Button icon={<Plus size={18} aria-hidden="true" />} onClick={() => setAdding(true)}>
            Add deal
          </Button>
        }
      />
      <DataTable
        rows={data ?? []}
        columns={columns}
        getRowId={getRowId}
        noun={{ one: 'deal', many: 'deals' }}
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
          <EmptyState title="No deals yet" action={<Button onClick={() => setAdding(true)}>Add deal</Button>}>
            Add your first one to start tracking what you could sell.
          </EmptyState>
        }
      />
      <DealForm open={adding} onOpenChange={setAdding} />
      <DealForm open={editing !== null} onOpenChange={(open) => !open && setEditing(null)} deal={editing} />
      <DeleteDeal deal={deleting} onClose={() => setDeleting(null)} />
    </>
  )
}
