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
import { isLate } from '../../lib/dates'
import { formatDate, plural } from '../../lib/format'
import { TimelinePanel } from '../activities/TimelinePanel'
import { LateChip } from '../deals/LateChip'
import { StageChip } from '../deals/StageChip'
import { isOpenStage } from '../deals/stages'
import { useContact, type ContactDeal, type ContactDetail } from './api'
import { ContactForm } from './ContactForm'
import { DeleteContact } from './DeleteContact'
import { StatusChip } from './StatusChip'

export function ContactPage() {
  const params = useParams()
  const id = Number(params.id)
  const { data, isPending, error, refetch } = useContact(id)

  if (!Number.isInteger(id)) return <NotFoundPage what="Contact" />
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
    if (error instanceof ApiError && error.status === 404) return <NotFoundPage what="Contact" />
    return <ErrorState message={error.message} onRetry={() => void refetch()} />
  }
  return <ContactView contact={data} />
}

function ContactView({ contact }: { contact: ContactDetail }) {
  const navigate = useNavigate()
  const [editing, setEditing] = useState(false)
  const [deleting, setDeleting] = useState(false)

  return (
    <>
      <PageHeader
        title={contact.name}
        subtitle={contact.job_title ? `${contact.job_title}, ${contact.organization_name}` : contact.organization_name}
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
              <Link to={`/organizations/${contact.organization_id}`} className="font-semibold hover:underline">
                {contact.organization_name}
              </Link>
            </Detail>
            <Detail label="Status">
              <StatusChip status={contact.status} />
            </Detail>
            <Detail label="Job title">{contact.job_title ?? <Empty />}</Detail>
            <Detail label="Email">
              {contact.email ? (
                <a href={`mailto:${contact.email}`} className="text-link underline-offset-2 hover:underline">
                  {contact.email}
                </a>
              ) : (
                <Empty />
              )}
            </Detail>
            <Detail label="Phone">
              {contact.phone ? <span className="mono text-[13px]">{contact.phone}</span> : <Empty />}
            </Detail>
          </dl>
          <AddedBy record={contact} className="mt-4" />
        </Panel>
        <div className="col-span-8 @max-[1000px]:col-span-12 grid gap-5">
          <Panel aria-labelledby="deals-title">
            <h2 id="deals-title" className="type-panel-title mb-1">
              Deals
            </h2>
            <p className="type-caption mb-3 text-muted">
              {contact.deals.length === 0
                ? 'Not the main contact on any deal'
                : `Main contact on ${plural(contact.deals.length, 'deal')}`}
            </p>
            <DealsList deals={contact.deals} />
          </Panel>
          {/* RUL-5: this contact's entries and those of the deals where they are the main contact. */}
          <TimelinePanel about={{ type: 'contact', id: contact.id }} showDeal />
        </div>
      </div>
      <ContactForm open={editing} onOpenChange={setEditing} contact={contact} />
      <DeleteContact
        contact={deleting ? contact : null}
        onClose={() => setDeleting(false)}
        // Deleting from a page returns to that section's table (DET-4).
        onDeleted={() => void navigate('/contacts')}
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

function Empty() {
  return <span className="text-muted">Not set</span>
}

function DealsList({ deals }: { deals: ContactDeal[] }) {
  const { today } = useMeta()
  if (deals.length === 0) return <p className="py-3 text-muted">No deals yet.</p>
  return (
    <table className="w-full border-collapse text-left">
      <thead>
        <tr className="type-th text-muted">
          <th scope="col" className="h-8 pr-4 font-semibold">
            Name
          </th>
          <th scope="col" className="h-8 pr-4 font-semibold">
            Stage
          </th>
          <th scope="col" className="h-8 pr-4 text-right font-semibold">
            Value
          </th>
          <th scope="col" className="h-8 pl-4 font-semibold">
            Close date
          </th>
        </tr>
      </thead>
      <tbody>
        {deals.map((deal) => {
          const late = isLate(isOpenStage(deal.stage), deal.close_date, today)
          return (
            <tr key={deal.id} className="h-[52px] shadow-[inset_0_1px_0_var(--color-divider)]">
              <td className="pr-4">
                <Link to={`/deals/${deal.id}`} className="font-semibold hover:underline">
                  {deal.name}
                </Link>
              </td>
              <td className="pr-4">
                <StageChip stage={deal.stage} />
              </td>
              <td className="pr-4 text-right">
                <Money value={deal.value} />
              </td>
              <td className="pl-4">
                {deal.close_date ? (
                  <span className="inline-flex items-center gap-2">
                    <span className={late ? 'font-semibold text-alert' : undefined}>{formatDate(deal.close_date)}</span>
                    {late ? <LateChip /> : null}
                  </span>
                ) : (
                  <span className="text-muted">–</span>
                )}
              </td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}
