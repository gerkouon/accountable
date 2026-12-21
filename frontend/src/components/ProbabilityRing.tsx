/** A probability as a number with a small ring beside it, filled in ink as far as the percentage (spec 2.6). */
export function ProbabilityRing({ value }: { value: number }) {
  const radius = 8
  const circumference = 2 * Math.PI * radius
  return (
    <span className="mono flex items-center gap-1.5 text-[12px] leading-4 font-medium text-muted">
      <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true">
        <circle cx="11" cy="11" r={radius} fill="none" stroke="var(--color-divider)" strokeWidth="3.5" />
        <circle
          cx="11"
          cy="11"
          r={radius}
          fill="none"
          stroke="var(--color-ink)"
          strokeWidth="3.5"
          strokeLinecap="round"
          strokeDasharray={`${(circumference * Math.max(0, Math.min(100, value))) / 100} ${circumference}`}
          transform="rotate(-90 11 11)"
        />
      </svg>
      <span>
        <span className="sr-only">Probability </span>
        {value}%
      </span>
    </span>
  )
}
