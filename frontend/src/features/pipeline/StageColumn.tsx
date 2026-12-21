import { Droppable } from '@hello-pangea/dnd'
import { Plus } from 'lucide-react'
import { useLayoutEffect, useRef } from 'react'
import { cn } from '../../lib/cn'
import { formatMoney } from '../../lib/format'
import type { Deal } from '../deals/api'
import type { StageInfo } from '../deals/stages'
import { DealCard } from './DealCard'
import { columnFigures } from './pipeline'

type Props = {
  stage: StageInfo
  deals: Deal[]
  today: string
  landedId: number | null
  /** Where the carried card will land in this column, or null when it is not over this column. */
  gapIndex: number | null
  onAdd: (stage: string) => void
  onOpen: (id: number) => void
}

/**
 * PIP-1 and PIP-5: one column. Its header is filled with the stage's color and holds the name, the count, the plus button, the total and,
 * for open stages, the expected revenue. The cards scroll inside the column and the header stays put.
 */
export function StageColumn({ stage, deals, today, landedId, gapIndex, onAdd, onOpen }: Props) {
  const figures = columnFigures(deals)
  return (
    <section
      aria-label={stage.name}
      data-stage={stage.key}
      // The width of 232 px is stated, not left to the cards: the board is as wide as its columns, so without it the longest card text
      // would stretch every column. On a wide screen they still grow to share the width (spec: at least 232 px, about four and a half at 1280).
      className="flex min-h-0 w-[232px] min-w-[232px] flex-[1_0_232px] flex-col overflow-hidden rounded-panel bg-panel shadow-panel"
    >
      <header className="px-4 pt-4 pb-3.5" style={{ background: stage.head, color: stage.headInk }}>
        <div className="flex items-center gap-2">
          <h2 className="text-[17px] leading-6 font-semibold">{stage.name}</h2>
          <span
            className="mono min-w-[26px] rounded-full px-2 text-center text-[12px] leading-6 font-semibold"
            style={{ background: stage.pill }}
            aria-label={`${figures.count} deals`}
          >
            {figures.count}
          </span>
          <button
            type="button"
            aria-label={`Add deal in ${stage.name}`}
            onClick={() => onAdd(stage.key)}
            className="ml-auto grid size-[30px] place-items-center rounded-[10px] transition-[filter] duration-100 hover:brightness-110 hover:saturate-110"
            style={{ background: stage.pill }}
          >
            <Plus size={18} aria-hidden="true" />
          </button>
        </div>
        <p className="type-column-total mt-3" aria-label={`Total ${formatMoney(figures.value)}`}>
          {formatMoney(figures.value)}
        </p>
        <p className="text-[12px] leading-[18px] font-medium">
          {stage.open
            ? `Expected ${formatMoney(figures.expected)}`
            : stage.key === 'won'
              ? 'Won to date'
              : 'Lost to date'}
        </p>
      </header>
      <Droppable droppableId={stage.key}>
        {(provided, snapshot) => (
          <div
            ref={provided.innerRef}
            {...provided.droppableProps}
            className={cn(
              'scroll-thin relative min-h-0 flex-1 overflow-y-auto p-3 pb-1 transition-colors duration-100',
              snapshot.isDraggingOver && 'bg-tint-green',
            )}
          >
            {gapIndex !== null ? <LandingGap index={gapIndex} /> : null}
            {deals.map((deal, index) => (
              <DealCard
                key={deal.id}
                deal={deal}
                index={index}
                today={today}
                landed={landedId === deal.id}
                onOpen={onOpen}
              />
            ))}
            {provided.placeholder}
          </div>
        )}
      </Droppable>
    </section>
  )
}

/**
 * PIP-3: the Sea Green gap where the carried card will land. The library makes the room by sliding cards aside, but it draws nothing in
 * it. The gap is put where the card at `index` sits in the layout, before the slide, or after the last card for the end of the column.
 * The list is the parent element, and the cards are its children.
 */
function LandingGap({ index }: { index: number }) {
  const gap = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const element = gap.current
    const list = element?.parentElement
    if (!element || !list) return
    const cards = [...list.querySelectorAll<HTMLElement>(':scope > [data-deal]')].filter(
      (card) => getComputedStyle(card).position !== 'fixed',
    )
    const carried = [...document.querySelectorAll<HTMLElement>('[data-deal]')].find(
      (card) => getComputedStyle(card).position === 'fixed',
    )
    const next = cards[index]
    const last = cards[cards.length - 1]
    element.style.top = `${next ? next.offsetTop : last ? last.offsetTop + last.offsetHeight + 8 : 12}px`
    element.style.height = `${carried?.offsetHeight ?? 120}px`
  }, [index])
  return (
    <div
      ref={gap}
      data-landing-gap=""
      aria-hidden="true"
      className="pointer-events-none absolute inset-x-3 rounded-card bg-[color-mix(in_srgb,var(--color-primary)_45%,var(--color-panel))] transition-[top] duration-200 ease-out"
    />
  )
}
