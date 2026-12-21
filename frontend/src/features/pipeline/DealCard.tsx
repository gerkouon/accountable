import type { KeyboardEvent } from 'react'
import { Draggable } from '@hello-pangea/dnd'
import { CalendarIcon } from '../../components/icons'
import { Money } from '../../components/Money'
import { ProbabilityRing } from '../../components/ProbabilityRing'
import { cn } from '../../lib/cn'
import { isLate } from '../../lib/dates'
import { formatDate } from '../../lib/format'
import type { Deal } from '../deals/api'
import { LateChip } from '../deals/LateChip'
import { isOpenStage } from '../deals/stages'

type Props = {
  deal: Deal
  index: number
  today: string
  /** True for a moment after the card was dropped, so it flashes Sea Green (spec 2.6). */
  landed: boolean
  onOpen: (id: number) => void
}

/**
 * PIP-2: the deal's name, organization and main contact, value, probability with its ring, and close date with a Late chip when it
 * applies. A click or Enter opens the deal. Space picks the card up, the arrow keys move it, and Space drops it (PIP-4).
 */
export function DealCard({ deal, index, today, landed, onOpen }: Props) {
  const late = isLate(isOpenStage(deal.stage), deal.close_date, today)
  const open = () => onOpen(deal.id)

  return (
    <Draggable draggableId={String(deal.id)} index={index}>
      {(provided, snapshot) => {
        const style = provided.draggableProps.style
        // While it is carried the card tilts a little. The drop animation sets its own transform, so it is left alone.
        const carried = snapshot.isDragging && !snapshot.isDropAnimating
        return (
          <div
            ref={provided.innerRef}
            {...provided.draggableProps}
            {...provided.dragHandleProps}
            // The drag handle brings these too. They are written out because a card is a button: it opens its deal.
            role="button"
            tabIndex={0}
            data-deal={deal.id}
            data-stage={deal.stage}
            onClick={open}
            onKeyDown={(event: KeyboardEvent) => {
              if (event.key === 'Enter') open()
            }}
            style={carried && style?.transform ? { ...style, transform: `${style.transform} rotate(2deg)` } : style}
            className={cn(
              'mb-2 cursor-grab rounded-card bg-page px-3 pt-3 pb-2.5 transition-[background-color,box-shadow] duration-100',
              'hover:bg-raised hover:shadow-lift',
              snapshot.isDragging && 'bg-raised shadow-lift',
              landed && !snapshot.isDragging && 'animate-[landed_1.2s_ease-out]',
            )}
          >
            <p className="line-clamp-2 font-semibold">{deal.name}</p>
            <p className="mt-0.5 truncate text-[12px] leading-4 text-muted">
              {deal.organization_name} · {deal.contact_name}
            </p>
            <div className="mt-2.5 flex items-center justify-between gap-2">
              <Money value={deal.value} className="text-[14px] font-semibold tracking-[-0.02em]" />
              <ProbabilityRing value={deal.probability} />
            </div>
            <div
              className={cn(
                'mt-2 flex items-center gap-1.5 text-[12px] leading-5',
                late ? 'font-semibold text-alert' : 'text-muted',
              )}
            >
              <CalendarIcon size={13} aria-hidden="true" className="flex-none" />
              <span>{deal.close_date ? formatDate(deal.close_date) : 'No close date'}</span>
              {late ? (
                <span className="ml-auto">
                  <LateChip compact />
                </span>
              ) : null}
            </div>
          </div>
        )
      }}
    </Draggable>
  )
}
