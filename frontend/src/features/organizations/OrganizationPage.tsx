import { Pencil, Plus, Trash2 } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { useMeta } from '../../api/meta'
import { ApiError } from '../../api/client'
import { AddedBy } from '../../components/AddedBy'
import { Button } from '../../components/Button'
import { ErrorState } from '../../components/ErrorState'
import { LoadingBlock, Skeleton } from '../../components/Skeleton'
import { Money } from '../../components/Money'
import { NotFoundPage } from '../../components/NotFoundPage'
import { PageHeader } from '../../components/PageHeader'
import { Panel } from '../../components/Panel'
import { isLate } from '../../lib/dates'
import { formatDate, plural } from '../../lib/format'
import { ContactForm } from '../contacts/ContactForm'
import { StatusChip } from '../contacts/StatusChip'
import { DealForm } from '../deals/DealForm'
import { LateChip } from '../deals/LateChip'
import { StageChip } from '../deals/StageChip'
import { isOpenStage } from '../deals/stages'
import { useOrganization, type OrganizationContact, type OrganizationDeal, type OrganizationDetail } from './api'
import { DeleteOrganization } from './OrganizationsPage'
import { OrganizationForm } from './OrganizationForm'
import { WebsiteLink } from './WebsiteLink'

export function OrganizationPage() {
  const params = useParams()
  const id = Number(params.id)
  const { data, isPending, error, refetch } = useOrganization(id)

  if (!Number.isInteger(id)) return <NotFoundPage what="Organization" />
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
    if (error instanceof ApiError && error.status === 404) return <NotFoundPage what="Organization" />
    return <ErrorState message={error.message} onRetry={() => void refetch()} />
  }
  return <OrganizationView organization={data} />
}

function OrganizationView({ organization }: { organization: OrganizationDetail }) {
  const navigate = useNavigate()
  const [editing, setEditing] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [addingContact, setAddingContact] = useState(false)
  const [addingDeal, setAddingDeal] = useState(false)

  return (
    <>
      <PageHeader
        title={organization.name}
        subtitle={organization.industry ?? undefined}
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
            <Detail label="Website">
              {organization.website ? <WebsiteLink website={organization.website} /> : <Empty />}
            </Detail>
            <Detail label="Industry">{organization.industry ?? <Empty />}</Detail>
            <Detail label="Notes">
              {organization.notes ? <span className="whitespace-pre-wrap">{organization.notes}</span> : <Empty />}
            </Detail>
          </dl>
          <AddedBy record={organization} className="mt-4" />
        </Panel>
        <div className="col-span-8 @max-[1000px]:col-span-12 grid gap-5">
          <Panel aria-labelledby="contacts-title">
            <div className="mb-3 flex items-start justify-between gap-4">
              <div>
                <h2 id="contacts-title" className="type-panel-title mb-1">
                  Contacts
                </h2>
                <p className="type-caption text-muted">{plural(organization.contacts.length, 'contact')}</p>
              </div>
              <Button
                variant="quiet"
                icon={<Plus size={16} aria-hidden="true" />}
                onClick={() => setAddingContact(true)}
              >
                Add contact
              </Button>
            </div>
            <ContactsList contacts={organization.contacts} />
          </Panel>
          <Panel aria-labelledby="deals-title">
            <div className="mb-3 flex items-start justify-between gap-4">
              <div>
                <h2 id="deals-title" className="type-panel-title mb-1">
                  Deals
                </h2>
                <p className="type-caption text-muted">{plural(organization.deals.length, 'deal')}</p>
              </div>
              <Button variant="quiet" icon={<Plus size={16} aria-hidden="true" />} onClick={() => setAddingDeal(true)}>
                Add deal
              </Button>
            </div>
            <DealsList deals={organization.deals} />
          </Panel>
        </div>
      </div>
      <OrganizationForm open={editing} onOpenChange={setEditing} organization={organization} />
      <ContactForm open={addingContact} onOpenChange={setAddingContact} organizationId={organization.id} />
      <DealForm open={addingDeal} onOpenChange={setAddingDeal} organizationId={organization.id} />
      <DeleteOrganization
        organization={deleting ? organization : null}
        onClose={() => setDeleting(false)}
        // Deleting from a page returns to that section's table (DET-4).
        onDeleted={() => void navigate('/organizations')}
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

function ContactsList({ contacts }: { contacts: OrganizationContact[] }) {
  if (contacts.length === 0) return <p className="py-3 text-muted">No contacts yet.</p>
  return (
    <table className="w-full border-collapse text-left">
      <thead>
        <tr className="type-th text-muted">
          <th scope="col" className="h-8 pr-4 font-semibold">
            Name
          </th>
          <th scope="col" className="h-8 pr-4 font-semibold">
            Job title
          </th>
          <th scope="col" className="h-8 pr-4 font-semibold">
            Email
          </th>
          <th scope="col" className="h-8 font-semibold">
            Status
          </th>
        </tr>
      </thead>
      <tbody>
        {contacts.map((contact) => (
          <tr key={contact.id} className="h-[52px] shadow-[inset_0_1px_0_var(--color-divider)]">
            <td className="pr-4">
              <Link to={`/contacts/${contact.id}`} className="font-semibold hover:underline">
                {contact.name}
              </Link>
            </td>
            <td className="pr-4">{contact.job_title ?? <span className="text-muted">–</span>}</td>
            <td className="pr-4">{contact.email ?? <span className="text-muted">–</span>}</td>
            <td>
              <StatusChip status={contact.status} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function DealsList({ deals }: { deals: OrganizationDeal[] }) {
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
