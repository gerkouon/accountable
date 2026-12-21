import { Bar, BarChart, CartesianGrid, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { niceTicks } from '../../lib/chart'
import { plural } from '../../lib/format'
import { ChartTable, ChartTooltip } from './ChartTooltip'
import type { MonthRow } from './months'

const BAR = 'var(--color-primary)'
const AXIS = 'var(--color-muted)'
const GRID = 'var(--color-divider)'

/** DSH-3: deals won by month. Sea Green bars up to 40 px wide with rounded tops and the count above each. With 12 months the labels are one letter. */
export function DealsBar({ rows }: { rows: MonthRow[] }) {
  const ticks = niceTicks(Math.max(...rows.map((row) => row.deals)), 3, true)
  const narrow = rows.length > 6

  return (
    <div role="group" aria-label="Bar chart of deals won by month" data-testid="deals-bar">
      <ResponsiveContainer width="100%" height={300}>
        <BarChart data={rows} margin={{ top: 36, right: 8, bottom: 0, left: 0 }}>
          <CartesianGrid vertical={false} stroke={GRID} />
          <XAxis
            dataKey={narrow ? 'initial' : 'label'}
            tickLine={false}
            axisLine={false}
            tickMargin={10}
            tick={{ fontSize: 12, fill: AXIS }}
            interval={0}
          />
          <YAxis
            width={26}
            tickLine={false}
            axisLine={false}
            ticks={ticks.values}
            domain={[0, ticks.max]}
            allowDecimals={false}
            tick={{ fontSize: 12, fill: AXIS, fontFamily: 'var(--font-mono)' }}
          />
          <Tooltip
            cursor={{ fill: 'var(--color-chart-cursor)', stroke: 'var(--color-chart-cursor-edge)' }}
            content={({ active, payload }) => {
              const row = active ? (payload?.[0]?.payload as MonthRow | undefined) : undefined
              if (!row) return null
              return (
                <ChartTooltip title={row.partial ? `${row.long}, so far` : row.long}>
                  {plural(row.deals, 'deal')} won
                </ChartTooltip>
              )
            }}
          />
          <Bar dataKey="deals" fill={BAR} maxBarSize={40} radius={[8, 8, 0, 0]} isAnimationActive={false}>
            <LabelList
              dataKey="deals"
              position="top"
              offset={8}
              fontSize={12}
              fontWeight={600}
              fill="var(--color-ink)"
              fontFamily="var(--font-mono)"
            />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
      <ChartTable
        caption="Deals won by month"
        head={['Month', 'Deals won']}
        rows={rows.map((row) => [row.long, String(row.deals)])}
      />
    </div>
  )
}
