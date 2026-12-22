import { Mail, StickyNote } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { ApiError } from '../../api/client'
import { AddedBy } from '../../components/AddedBy'
import { PhoneIcon } from '../../components/icons'
import { toast } from '../../lib/toast'
import { DoneCheckbox } from '../activities/DoneCheckbox'
import { DueChip } from '../activities/DueChip'
import { useSetFollowUpDone } from '../activities/api'
import { aboutPath, type FollowUp } from './api'

const KIND_ICON = { note: StickyNote, call: PhoneIcon, email: Mail } as const

/**
 * DSH-6 and DSH-8: overdue follow-ups first, then the next 14 days, each with its Done checkbox. Ticking one shows it done at once, and it
 * leaves the list when the refreshed figures arrive.
 */
export function FollowUps({ items, today }: { items: FollowUp[]; today: string }) {
  const setDone = useSetFollowUpDone()
  const [ticked, setTicked] = useState<ReadonlySet<number>>(new Set())

  // `mutateAsync`, not `mutate` with `onError`: that callback only runs for the latest tick, and would lose an earlier failure.
  const tick = async (item: FollowUp, done: boolean) => {
    setTicked((current) => new Set(done ? [...current, item.id] : [...current].filter((id) => id !== item.id)))
    try {
      await setDone.mutateAsync({ id: item.id, done })
    } catch (failure) {
      setTicked((current) => new Set([...current].filter((id) => id !== item.id)))
      toast.error(failure instanceof ApiError ? failure.detail : 'The follow-up could not be saved. Try again.')
    }
  }

  if (items.length === 0) return <p className="py-10 text-center text-muted">No follow-ups due.</p>

  return (
    <ul className="scroll-thin -mx-2 grid max-h-[600px] gap-[7px] overflow-auto px-2" aria-label="Follow-ups">
      {items.map((item) => {
        const Icon = KIND_ICON[item.kind as keyof typeof KIND_ICON] ?? StickyNote
        const done = ticked.has(item.id)
        return (
          <li
            key={item.id}
            className="grid grid-cols-[26px_1fr_auto] items-center gap-3.5 rounded-card bg-page px-3.5 py-[15px]"
          >
            <DoneCheckbox
              checked={done}
              onChange={(checked) => void tick(item, checked)}
              label={`${done ? 'Mark not done' : 'Mark done'}: ${item.description}`}
            />
            <div className="min-w-0">
              <p className="font-semibold">{item.description}</p>
              <p className="mt-0.5 flex items-center gap-1.5 text-[12px] leading-4 text-muted">
                <Icon size={13} aria-hidden="true" className="flex-none" />
                <span className="min-w-0 truncate">
                  <Link to={aboutPath(item)} className="hover:text-ink hover:underline">
                    {item.subject}
                  </Link>{' '}
                  · {item.organization}
                </span>
              </p>
              <AddedBy record={item} className="mt-0.5" />
            </div>
            <DueChip followUpDate={item.follow_up_date} done={done} today={today} />
          </li>
        )
      })}
    </ul>
  )
}
