import { ArrowRightLeft, Mail, StickyNote } from 'lucide-react'
import type { ReactNode } from 'react'
import { CustomerIcon, PhoneIcon } from '../../components/icons'
import { cn } from '../../lib/cn'
import type { EntryKind } from './api'

type Look = { icon: ReactNode; name: string; className: string }

const size = 16

/** The round icon of each kind of entry. Notes, calls and emails are a Midnight tint, stage moves Cerulean, customers Sea Green (spec 2.6). */
const LOOKS: Record<EntryKind, Look> = {
  note: { icon: <StickyNote size={size} aria-hidden="true" />, name: 'Note', className: 'bg-tint-midnight text-ink' },
  call: { icon: <PhoneIcon size={size} aria-hidden="true" />, name: 'Call', className: 'bg-tint-midnight text-ink' },
  email: { icon: <Mail size={size} aria-hidden="true" />, name: 'Email', className: 'bg-tint-midnight text-ink' },
  stage_move: {
    icon: <ArrowRightLeft size={size} aria-hidden="true" />,
    name: 'Stage change',
    className: 'bg-tint-cerulean text-ink',
  },
  became_customer: {
    icon: <CustomerIcon size={size} aria-hidden="true" />,
    name: 'New customer',
    className: 'bg-primary text-midnight',
  },
}

export const kindName = (kind: EntryKind) => LOOKS[kind].name

/** The icon is decoration. The kind is written next to it, so color and shape are never the only signal. */
export function EntryIcon({ kind, className }: { kind: EntryKind; className?: string }) {
  const look = LOOKS[kind]
  return (
    <span className={cn('grid size-8 flex-none place-items-center rounded-full', look.className, className)}>
      {look.icon}
    </span>
  )
}
