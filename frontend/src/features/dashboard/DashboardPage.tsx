import { Layers, Target, TriangleAlert } from 'lucide-react'
import { useState } from 'react'
import { useMeta } from '../../api/meta'
import { ErrorState } from '../../components/ErrorState'
import { Figure, FigureTile } from '../../components/FigureTile'
import { CoinsIcon } from '../../components/icons'
import { PageHeader } from '../../components/PageHeader'
import { Panel } from '../../components/Panel'
import { SegmentedControl } from '../../components/SegmentedControl'
import { LoadingBlock, Skeleton } from '../../components/Skeleton'
import { formatLongDate, plural } from '../../lib/format'
import { useDashboard, type Dashboard, type Months } from './api'
import { DealsBar } from './DealsBar'
import { FollowUps } from './FollowUps'
import { Funnel } from './Funnel'
import { nameMonths } from './months'
import { PanelHead } from './PanelHead'
import { PipelineStack } from './PipelineStack'
import { RecentActivity } from './RecentActivity'
import { RevenueLine } from './RevenueLine'
import { Sparkline } from './Sparkline'

const SEGMENTS = [
  { value: '3', label: '3 months' },
  { value: '6', label: '6 months' },
  { value: '12', label: '12 months' },
] as const

/** DSH-1 to DSH-8. Every figure is worked out by the server, so the page only lays them out. */
export function DashboardPage() {
  const meta = useMeta()
  const [months, setMonths] = useState<Months>(6)
  const { data, error, refetch } = useDashboard(months)

  return (
    <>
      <PageHeader
        title="Dashboard"
        subtitle={formatLongDate(meta.today)}
        actions={
          <SegmentedControl
            size="large"
            label="Months shown"
            value={String(months) as '3' | '6' | '12'}
            onChange={(value) => setMonths(Number(value) as Months)}
            segments={SEGMENTS}
          />
        }
      />
      {data ? (
        <Figures data={data} today={meta.today} />
      ) : error ? (
        <ErrorState message={error.message} onRetry={() => void refetch()} />
      ) : (
        <Loading />
      )}
    </>
  )
}

function Loading() {
  return (
    <LoadingBlock label="Loading the dashboard" className="grid gap-5">
      <div className="grid grid-cols-4 gap-5 @max-[1000px]:grid-cols-2">
        {[0, 1, 2, 3].map((index) => (
          <Skeleton key={index} className="h-[164px] rounded-panel" />
        ))}
      </div>
      <Skeleton className="h-[400px] rounded-panel" />
      <Skeleton className="h-[400px] rounded-panel" />
    </LoadingBlock>
  )
}

function Figures({ data, today }: { data: Dashboard; today: string }) {
  const { tiles } = data
  const rows = nameMonths(data.by_month, today)
  const nothingWon = tiles.won_count === 0

  return (
    <div className="grid gap-5">
      <div className="grid grid-cols-4 gap-5 @max-[1000px]:grid-cols-2">
        <FigureTile
          tone="green"
          title="Open pipeline"
          icon={<Layers size={20} />}
          caption={plural(tiles.open_count, 'open deal')}
        >
          <Figure value={tiles.open_value} />
        </FigureTile>
        <FigureTile
          tone="gold"
          title="Expected revenue"
          icon={<Target size={20} />}
          caption="Value times chance of close"
        >
          <Figure value={tiles.expected_revenue} />
        </FigureTile>
        <FigureTile
          tone="coral"
          title={`Won, last ${data.months} months`}
          icon={<CoinsIcon size={20} />}
          caption={plural(tiles.won_count, 'deal')}
          corner={<Sparkline values={rows.map((row) => row.revenue)} />}
        >
          <Figure value={tiles.won_value} />
        </FigureTile>
        <FigureTile tone="white" title="Needs attention" icon={<TriangleAlert size={20} />}>
          <div className="grid grid-cols-2 gap-3">
            <Count value={tiles.overdue_follow_ups} one="overdue follow-up" many="overdue follow-ups" />
            <Count value={tiles.late_deals} one="late deal" many="late deals" />
          </div>
        </FigureTile>
      </div>

      <div className="grid grid-cols-12 gap-5">
        <Panel className="col-span-8 @max-[1000px]:col-span-12">
          <PanelHead
            title="Revenue won by month"
            caption="US dollars, by close date"
            right={
              <p className="flex items-baseline gap-2.5">
                <span className="mono text-[14px] leading-5 font-semibold text-muted">USD</span>
                <span className="type-hero">{new Intl.NumberFormat('en-US').format(tiles.won_value)}</span>
                <span className="text-[13px] text-muted">in {data.months} months</span>
              </p>
            }
          />
          {nothingWon ? <Nothing>No deals were won in these months.</Nothing> : <RevenueLine rows={rows} />}
        </Panel>
        <Panel className="col-span-4 @max-[1000px]:col-span-12">
          <PanelHead title="Deals won by month" caption="Number of deals" />
          {nothingWon ? <Nothing>No deals were won in these months.</Nothing> : <DealsBar rows={rows} />}
        </Panel>

        <Panel className="col-span-5 @max-[1000px]:col-span-12">
          <PanelHead
            title="Open pipeline by stage"
            caption="Wider means more value. The solid part is expected revenue."
          />
          <PipelineStack rows={data.pipeline} />
        </Panel>
        <Panel className="col-span-7 @max-[1000px]:col-span-12">
          <PanelHead
            title="Sales funnel"
            caption="Value of all deals that reached each stage. The percentage is the share carried on from the stage before."
          />
          <Funnel rows={data.funnel} lost={data.lost} />
        </Panel>

        <Panel className="col-span-6 @max-[1000px]:col-span-12">
          <PanelHead title="Follow-ups" caption="Overdue first, then the next 14 days" />
          <FollowUps items={data.followups} today={today} />
        </Panel>
        <Panel className="col-span-6 @max-[1000px]:col-span-12">
          <PanelHead title="Recent activity" caption="The latest 10 entries" />
          <RecentActivity items={data.recent} today={today} />
        </Panel>
      </div>
    </div>
  )
}

function Count({ value, one, many }: { value: number; one: string; many: string }) {
  return (
    <div>
      <p className="type-figure flex items-center gap-2.5">
        <span aria-hidden="true" className="size-3 rounded-full bg-highlight" />
        {value}
      </p>
      <p className="text-[13px] leading-[18px] font-medium text-muted">
        <KeepLastWord text={value === 1 ? one : many} />
      </p>
    </div>
  )
}

/** The last word stays whole, so `overdue follow-ups` can wrap before `follow-ups` but never inside it. The words are the same. */
function KeepLastWord({ text }: { text: string }) {
  const cut = text.lastIndexOf(' ')
  if (cut === -1) return <>{text}</>
  return (
    <>
      {text.slice(0, cut + 1)}
      <span className="whitespace-nowrap">{text.slice(cut + 1)}</span>
    </>
  )
}

function Nothing({ children }: { children: string }) {
  return <p className="grid h-[300px] place-items-center text-muted">{children}</p>
}
