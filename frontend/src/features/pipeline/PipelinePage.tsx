import { DragDropContext, type DropResult } from '@hello-pangea/dnd'
import { Plus } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { useMeta } from '../../api/meta'
import { Button } from '../../components/Button'
import { ErrorState } from '../../components/ErrorState'
import { PageHeader } from '../../components/PageHeader'
import { LoadingBlock, Skeleton } from '../../components/Skeleton'
import { cn } from '../../lib/cn'
import { formatMoney, plural } from '../../lib/format'
import { useDeals } from '../deals/api'
import { DealForm } from '../deals/DealForm'
import { STAGES } from '../deals/stages'
import { useMoveDeal } from './api'
import { boardFigures, groupByStage } from './pipeline'
import { StageColumn } from './StageColumn'

/**
 * PIP-1 to PIP-8. The window scrolls sideways when six columns don't fit, and each column scrolls up and down (plan, call 9). The board
 * is not a scroll container itself, because the drag library supports one scroll parent for each column.
 */
export function PipelinePage() {
  const { today } = useMeta()
  const navigate = useNavigate()
  const { data: deals, error, refetch } = useDeals()
  const move = useMoveDeal()
  // The stage the deal form opens at, or null while it is closed (PIP-6).
  const [adding, setAdding] = useState<string | null>(null)
  const [landedId, setLandedId] = useState<number | null>(null)
  // Where the carried card is over: the column and the index it would land at. Null when nothing is carried.
  const [over, setOver] = useState<{ stage: string; index: number } | null>(null)
  const landedTimer = useRef<number | undefined>(undefined)
  useEffect(() => () => window.clearTimeout(landedTimer.current), [])

  const columns = useMemo(() => groupByStage(deals ?? []), [deals])
  const figures = boardFigures(columns)

  const onDragEnd = ({ source, destination, draggableId }: DropResult) => {
    setOver(null)
    // No destination means the drag was cancelled (Escape) or dropped outside every column.
    if (!destination) return
    if (destination.droppableId === source.droppableId && destination.index === source.index) return
    const id = Number(draggableId)
    move.mutate({ id, stage: destination.droppableId, index: destination.index })
    setLandedId(id)
    window.clearTimeout(landedTimer.current)
    landedTimer.current = window.setTimeout(() => setLandedId(null), 1300)
  }

  return (
    <div className="flex h-[calc(100vh-128px)] min-h-[480px] flex-col">
      {/* The title and figures keep the window's width, and scroll away with the board. */}
      <div className="w-[100cqw]">
        <PageHeader
          title="Pipeline"
          subtitle={
            deals
              ? `${plural(figures.openCount, 'open deal')}, ${formatMoney(figures.openValue)} in play`
              : 'Deals as cards, one column per stage.'
          }
          actions={
            <>
              <Stat tone="bg-primary" label="Open value" value={formatMoney(figures.openValue)} />
              <Stat tone="bg-secondary" label="Expected revenue" value={formatMoney(figures.expected)} />
              <Button icon={<Plus size={18} aria-hidden="true" />} onClick={() => setAdding('new')}>
                Add deal
              </Button>
            </>
          }
        />
      </div>
      {deals ? (
        <DragDropContext
          onDragStart={({ source }) => setOver({ stage: source.droppableId, index: source.index })}
          onDragUpdate={({ destination }) =>
            setOver(destination ? { stage: destination.droppableId, index: destination.index } : null)
          }
          onDragEnd={onDragEnd}
        >
          {/* The right padding is the page's own margin, and the room the Copilot panel covers. It is inside the board, so it still shows at
              the end of a sideways scroll. */}
          <div className="-mr-8 flex min-h-0 w-max min-w-[calc(100%+2rem+var(--aside))] flex-1 gap-3.5 pr-[calc(2rem+var(--aside))] pb-2">
            {STAGES.map((stage) => (
              <StageColumn
                key={stage.key}
                stage={stage}
                deals={columns[stage.key]}
                today={today}
                landedId={landedId}
                gapIndex={over?.stage === stage.key ? over.index : null}
                onAdd={setAdding}
                onOpen={(id) => void navigate(`/deals/${id}`)}
              />
            ))}
          </div>
        </DragDropContext>
      ) : error ? (
        <ErrorState message={error.message} onRetry={() => void refetch()} />
      ) : (
        <LoadingBlock label="Loading the pipeline" className="flex min-h-0 flex-1 gap-3.5">
          {STAGES.map((stage) => (
            <Skeleton key={stage.key} className="min-w-[232px] flex-[1_0_232px] rounded-panel" />
          ))}
        </LoadingBlock>
      )}
      <DealForm open={adding !== null} onOpenChange={(open) => !open && setAdding(null)} stage={adding ?? 'new'} />
    </div>
  )
}

function Stat({ tone, label, value }: { tone: string; label: string; value: string }) {
  return (
    <div
      role="group"
      aria-label={label}
      className={cn('flex min-w-[190px] flex-col justify-center rounded-card px-[18px] py-2 text-midnight', tone)}
    >
      <span className="text-[12px] leading-4 font-medium">{label}</span>
      <b className="mono text-[19px] leading-[26px] font-semibold tracking-[-0.02em]">{value}</b>
    </div>
  )
}
