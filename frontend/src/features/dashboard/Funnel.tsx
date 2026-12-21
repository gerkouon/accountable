import { formatMoney, plural } from '../../lib/format'
import { stageInfo } from '../deals/stages'
import type { FunnelRow } from './api'

/**
 * DSH-5: one bar for each of New, Qualified, Proposal, Negotiation and Won, as long as the value that reached it, compared with New.
 * Each row gives the value, the deals and, from Qualified on, the share carried on from the stage before. The text sits outside the bar.
 */
export function Funnel({ rows, lost }: { rows: FunnelRow[]; lost: { deals: number; value: number } }) {
  const widest = rows[0]?.value ?? 0
  return (
    <div>
      <ol className="grid gap-3.5" aria-label="Sales funnel">
        {rows.map((row) => {
          const info = stageInfo(row.stage)
          return (
            <li key={row.stage}>
              <div className="mb-1.5 flex items-baseline justify-between gap-3">
                <b className="flex items-center gap-2.5 text-[14px] font-semibold">
                  <i aria-hidden="true" className="size-3 rounded-[4px]" style={{ background: info.color }} />
                  {row.name}
                </b>
                <span className="mono text-[13px] leading-5 font-medium">
                  {formatMoney(row.value)}
                  <span className="ml-2 font-sans text-[12px] text-muted">{plural(row.deals, 'deal')}</span>
                  {row.carried_on !== null ? (
                    <span
                      className="ml-2.5 inline-block h-5 min-w-10 rounded-full bg-page px-2 text-center text-[11px] leading-5 text-muted"
                      aria-label={`${row.carried_on} percent carried on from the stage before`}
                    >
                      {row.carried_on}%
                    </span>
                  ) : null}
                </span>
              </div>
              <div
                className="h-[22px] rounded-[8px]"
                style={{
                  width: `${widest > 0 ? (row.value / widest) * 100 : 0}%`,
                  background: info.color,
                  minWidth: row.value > 0 ? 4 : 0,
                }}
              />
            </li>
          )
        })}
      </ol>
      <p className="mt-[18px] flex items-center gap-2.5 rounded-[12px] bg-tint-raspberry px-3.5 py-3 text-[13px] font-medium">
        <span aria-hidden="true" className="size-2.5 flex-none rounded-full bg-highlight" />
        Lost: {formatMoney(lost.value)} across {plural(lost.deals, 'deal')}
      </p>
    </div>
  )
}
