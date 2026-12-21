type Props = {
  values: readonly number[]
  width?: number
  height?: number
}

/** A tiny line of the monthly figures with a dot on the latest one. Decoration: the figures are in the tile and the chart. */
export function Sparkline({ values, width = 110, height = 44 }: Props) {
  const max = Math.max(...values, 0)
  const step = values.length > 1 ? (width - 8) / (values.length - 1) : 0
  const points = values.map((value, index): [number, number] => [
    index * step + 4,
    height - 4 - (max > 0 ? (value / max) * (height - 8) : 0),
  ])
  if (points.length === 0) return null
  const last = points[points.length - 1]
  return (
    <svg width={width} height={height} aria-hidden="true" className="opacity-90">
      <path
        d={`M${points.map((point) => point.join(' ')).join('L')}`}
        fill="none"
        stroke="var(--color-midnight)"
        strokeWidth={2.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx={last[0]} cy={last[1]} r={4} fill="var(--color-midnight)" />
    </svg>
  )
}
