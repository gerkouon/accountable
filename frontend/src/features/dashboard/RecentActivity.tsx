import { Link } from 'react-router'
import { AddedBy } from '../../components/AddedBy'
import { formatRecent } from '../../lib/format'
import { EntryIcon, kindName } from '../activities/EntryIcon'
import { aboutPath, type RecentEntry } from './api'

/** DSH-7: the latest 10 entries of any kind, newest first, as a timeline with an icon for each kind. Each links to its contact or deal. */
export function RecentActivity({ items, today }: { items: RecentEntry[]; today: string }) {
  if (items.length === 0) return <p className="py-10 text-center text-muted">Nothing logged yet.</p>
  return (
    <div className="scroll-thin -mx-2 max-h-[600px] overflow-auto px-2">
      <ol className="grid gap-1" aria-label="Recent activity">
        {items.map((item) => (
          <li
            key={item.id}
            data-kind={item.kind}
            className="relative grid grid-cols-[40px_1fr_auto] items-start gap-3.5 py-2 not-last:after:absolute not-last:after:top-12 not-last:after:-bottom-1 not-last:after:left-[19px] not-last:after:w-0.5 not-last:after:rounded-sm not-last:after:bg-divider not-last:after:content-['']"
          >
            <EntryIcon kind={item.kind} className="relative z-10 size-10!" />
            <div className="min-w-0">
              <p className="font-semibold">
                <span className="sr-only">{kindName(item.kind)}: </span>
                {item.description}
              </p>
              <p className="mt-0.5 text-[12px] leading-4 text-muted">
                <Link to={aboutPath(item)} className="hover:text-ink hover:underline">
                  {item.subject}
                </Link>{' '}
                · {item.organization}
              </p>
              <AddedBy record={item} className="mt-0.5" />
            </div>
            <time dateTime={item.occurred_at} className="pt-0.5 text-[12px] whitespace-nowrap text-muted">
              {formatRecent(item.occurred_at, today)}
            </time>
          </li>
        ))}
      </ol>
    </div>
  )
}
