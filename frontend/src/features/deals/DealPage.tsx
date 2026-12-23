import { Pencil, Trash2 } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { ApiError } from '../../api/client'
import { useMeta } from '../../api/meta'
import { AddedBy } from '../../components/AddedBy'
import { Button } from '../../components/Button'
import { ErrorState } from '../../components/ErrorState'
import { Money } from '../../components/Money'
import { NotFoundPage } from '../../components/NotFoundPage'
import { PageHeader } from '../../components/PageHeader'
import { Panel } from '../../components/Panel'
import { LoadingBlock, Skeleton } from '../../components/Skeleton'
import { TimelinePanel } from '../activities/TimelinePanel'
import { useDeal, type Deal } from './api'
import { CloseDate } from './DealsPage'
import { DealForm } from './DealForm'
import { DeleteDeal } from './DeleteDeal'
import { StageChip } from './StageChip'

export function DealPage() {
  const params = useParams()
  const id = Number(params.id)
  const { data, isPending, error, refetch } = useDeal(id)

  if (!Number.isInteger(id)) return <NotFoundPage what="Deal" />
  if (isPending) {
    return (
      <LoadingBlock label="Loading" className="grid gap-5">
        <Skeleton className="h-10 w-72" />
        <Skeleton className="h-56" />
      </LoadingBlock>
    )
  }
  // A failed refresh keeps the page, and a dialog open on it. A record that is gone does not stay.
  if (error && (!data || (error instanceof ApiError && error.status === 404))) {
    if (error instanceof ApiError && error.status === 404) return <NotFoundPage what="Deal" />
    return <ErrorState message={error.message} onRetry={() => void refetch()} />
  }
  return <DealView deal={data} />
}

function DealView({ deal }: { deal: Deal }) {
  const navigate = useNavigate()
  const { today } = useMeta()
  const [editing, setEditing] = useState(false)
  const [deleting, setDeleting] = useState(false)

  return (
    <>
      <PageHeader
        title={deal.name}
        subtitle={`${deal.organization_name} · ${deal.contact_name}`}
        actions={
          <>
            <Button variant="quiet" icon={<Pencil size={16} aria-hidden="true" />} onClick={() => setEditing(true)}>
              Edit
            </Button>
            <Button variant="quiet" icon={<Trash2 size={16} aria-hidden="true" />} onClick={() => setDeleting(true)}>
              Delete
            </Button>
          </>
        }
      />
      <div className="grid grid-cols-12 gap-5">
        <Panel className="col-span-4 @max-[1000px]:col-span-12 self-start" aria-labelledby="details-title">
          <h2 id="details-title" className="type-panel-title mb-4">
            Details
          </h2>
          <dl className="grid gap-4">
            <Detail label="Organization">
              <Link to={`/organizations/${deal.organization_id}`} className="font-semibold hover:underline">
                {deal.organization_name}
              </Link>
            </Detail>
            <Detail label="Main contact">
              <Link to={`/contacts/${deal.contact_id}`} className="font-semibold hover:underline">
                {deal.contact_name}
              </Link>
            </Detail>
            <Detail label="Stage">
              <StageChip stage={deal.stage} />
            </Detail>
            <Detail label="Value">
              <Money value={deal.value} />
            </Detail>
            <Detail label="Probability">
              <span className="mono">{deal.probability}%</span>
            </Detail>
            <Detail label="Close date">
              <CloseDate deal={deal} today={today} />
            </Detail>
          </dl>
          <AddedBy record={deal} className="mt-4" />
        </Panel>
        <TimelinePanel
          about={{ type: 'deal', id: deal.id }}
          className="col-span-8 @max-[1000px]:col-span-12 self-start"
        />
      </div>
      <DealForm open={editing} onOpenChange={setEditing} deal={deal} />
      <DeleteDeal
        deal={deleting ? deal : null}
        onClose={() => setDeleting(false)}
        // Deleting from a page returns to that section's table (DET-4).
        onDeleted={() => void navigate('/deals')}
      />
    </>
  )
}

function Detail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="type-caption mb-0.5 text-muted">{label}</dt>
      <dd>{children}</dd>
    </div>
  )
}
