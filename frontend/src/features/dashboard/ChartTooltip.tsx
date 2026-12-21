import type { ReactNode } from 'react'

/** The small Midnight card that shows a chart's value on hover and focus (spec 2.6). Charts give it the text. */
export function ChartTooltip({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="rounded-[12px] bg-midnight px-3 py-2 text-[12px] leading-4 text-ink-on-dark shadow-lift">
      <p className="font-semibold text-white">{title}</p>
      <p className="mt-0.5">{children}</p>
    </div>
  )
}

/** The figures of a chart as a table for screen readers. The drawing carries the same numbers for everyone else. */
export function ChartTable({
  caption,
  head,
  rows,
}: {
  caption: string
  head: [string, string]
  rows: [string, string][]
}) {
  return (
    <table className="sr-only">
      <caption>{caption}</caption>
      <thead>
        <tr>
          <th scope="col">{head[0]}</th>
          <th scope="col">{head[1]}</th>
        </tr>
      </thead>
      <tbody>
        {rows.map(([label, value]) => (
          <tr key={label}>
            <th scope="row">{label}</th>
            <td>{value}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
