import { formatMoney } from '../../lib/format'
import { stageInfo } from '../deals/stages'
import type { PipelineRow } from './api'

/**
 * DSH-4: the open pipeline as one bar, split into the four open stages. Each segment is as wide as its share of the open value, in the
 * stage's tint, filled from the left with the stage's color as far as its expected share. The names and percentages sit under it, and
 * a table lists the figures.
 */
export function PipelineStack({ rows }: { rows: PipelineRow[] }) {
  const total = rows.reduce((sum, row) => sum + row.value, 0)
  if (total === 0) return <p className="py-10 text-center text-muted">No open deals.</p>

  return (
    <div>
      <div className="mt-2 flex h-[88px] gap-1" role="list" aria-label="Open value by stage">
        {rows.map((row) => {
          const info = stageInfo(row.stage)
          return (
            <div
              key={row.stage}
              role="listitem"
              aria-label={`${row.name}: ${formatMoney(row.value)}, expected ${formatMoney(row.expected)}`}
              title={`${row.name}: ${formatMoney(row.value)}, expected ${formatMoney(row.expected)}`}
              className="relative min-w-1.5 overflow-hidden rounded-[12px]"
              style={{ flex: row.value, background: info.tint }}
            >
              <i
                className="absolute inset-y-0 left-0 block"
                style={{ width: `${row.value > 0 ? (row.expected / row.value) * 100 : 0}%`, background: info.color }}
              />
            </div>
          )
        })}
      </div>
      <div className="mt-2 flex gap-1 text-[12px] leading-4 text-muted" aria-hidden="true">
        {rows.map((row) => (
          <span
            key={row.stage}
            className="min-w-1.5 overflow-hidden text-ellipsis whitespace-nowrap"
            style={{ flex: row.value }}
          >
            <b className="font-semibold text-ink">{row.name}</b> {Math.round((row.value / total) * 100)}%
          </span>
        ))}
      </div>

      {/* Columns as in the mockup: a 12 px gap before each of the three numbers. */}
      <table className="mt-[18px] w-full border-collapse text-[13px]">
        <thead>
          <tr className="h-6 text-[12px] font-semibold text-muted">
            <th scope="col" className="text-left font-semibold">
              Stage
            </th>
            <th scope="col" className="w-14 pl-3 text-right font-semibold">
              Deals
            </th>
            <th scope="col" className="w-[132px] pl-3 text-right font-semibold">
              Value
            </th>
            <th scope="col" className="w-[132px] pl-3 text-right font-semibold">
              Expected
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={row.stage} className={index > 0 ? 'h-[54px] border-t border-divider' : 'h-[54px]'}>
              <th scope="row" className="text-left text-[14px] font-semibold">
                <span className="flex items-center gap-2.5">
                  <i
                    aria-hidden="true"
                    className="size-3 flex-none rounded-[4px]"
                    style={{ background: stageInfo(row.stage).color }}
                  />
                  {row.name}
                </span>
              </th>
              <td className="mono pl-3 text-right">{row.deals}</td>
              <td className="mono pl-3 text-right">{formatMoney(row.value)}</td>
              <td className="mono pl-3 text-right">{formatMoney(row.expected)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
