import { Area, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { labelAt, labelPlace, labelledPoints, niceTicks } from '../../lib/chart'
import { formatAmount, formatCompact, formatMoney, plural } from '../../lib/format'
import { ChartTable, ChartTooltip } from './ChartTooltip'
import type { MonthRow } from './months'

const LINE = 'var(--color-info)'
const TINT = 'var(--color-tint-cerulean)'
const AXIS = 'var(--color-muted)'
const GRID = 'var(--color-divider)'
/** The ring around a point is the panel's color, so the point stands clear of the line. */
const RING = 'var(--color-panel)'

type Props = { rows: MonthRow[] }

/**
 * DSH-3: revenue won by month. A Cerulean line with round points, a flat tint under it, and the value printed beside each point
 * (every point up to six months, otherwise the highest and the latest). Labels go above, below or to the side of a point so they never sit
 * on the line (`labelPlace`).
 */
export function RevenueLine({ rows }: Props) {
  const values = rows.map((row) => row.revenue)
  const ticks = niceTicks(Math.max(...values), 3)
  const printed = labelledPoints(values)

  return (
    <div role="group" aria-label="Line chart of revenue won by month" data-testid="revenue-line">
      <ResponsiveContainer width="100%" height={300}>
        <ComposedChart data={rows} margin={{ top: 36, right: 20, bottom: 0, left: 0 }}>
          <CartesianGrid vertical={false} stroke={GRID} />
          {/* A band scale puts each point in the middle of its month, over the month's name and the bar chart beside it (mockup 2). */}
          <XAxis
            dataKey="label"
            scale="band"
            tickLine={false}
            axisLine={false}
            tick={{ fontSize: 12, fill: AXIS }}
            tickMargin={10}
          />
          <YAxis
            width={52}
            tickLine={false}
            axisLine={false}
            ticks={ticks.values}
            domain={[0, ticks.max]}
            tickFormatter={formatCompact}
            tick={{ fontSize: 12, fill: AXIS, fontFamily: 'var(--font-mono)' }}
          />
          <Tooltip
            cursor={{ stroke: GRID, strokeWidth: 1 }}
            content={({ active, payload }) => {
              const row = active ? (payload?.[0]?.payload as MonthRow | undefined) : undefined
              if (!row) return null
              return (
                <ChartTooltip title={row.partial ? `${row.long}, so far` : row.long}>
                  <span className="mono">{formatMoney(row.revenue)}</span> from {plural(row.deals, 'deal')}
                </ChartTooltip>
              )
            }}
          />
          <Area
            dataKey="revenue"
            type="linear"
            stroke="none"
            fill={TINT}
            fillOpacity={1}
            isAnimationActive={false}
            activeDot={false}
          />
          <Line
            dataKey="revenue"
            type="linear"
            stroke={LINE}
            strokeWidth={4}
            strokeLinejoin="round"
            strokeLinecap="round"
            isAnimationActive={false}
            dot={({ cx, cy, index, payload }) => (
              <circle
                key={index}
                cx={cx}
                cy={cy}
                r={6}
                fill={LINE}
                stroke={RING}
                strokeWidth={3}
                data-point={(payload as MonthRow | undefined)?.month}
              />
            )}
            activeDot={{ r: 7, fill: LINE, stroke: RING, strokeWidth: 3 }}
            label={({ x, y, index }: { x?: number | string; y?: number | string; index?: number }) => {
              if (
                x === undefined ||
                y === undefined ||
                index === undefined ||
                index >= values.length ||
                !printed.has(index)
              )
                return <g key={index} />
              const at = labelAt(Number(x), Number(y), labelPlace(values, index))
              return (
                <text
                  key={index}
                  x={at.x}
                  y={at.y}
                  textAnchor={at.anchor}
                  fontSize={12}
                  fontWeight={600}
                  fill="var(--color-ink)"
                  fontFamily="var(--font-mono)"
                >
                  USD {formatAmount(values[index])}
                </text>
              )
            }}
          />
        </ComposedChart>
      </ResponsiveContainer>
      <ChartTable
        caption="Revenue won by month"
        head={['Month', 'Revenue']}
        rows={rows.map((row) => [row.long, formatMoney(row.revenue)])}
      />
    </div>
  )
}
