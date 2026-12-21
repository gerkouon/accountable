/** Pure helpers for the dashboard charts: axis steps, and where a value label goes so it stays off the line (spec 2.6). */

/** Round axis steps (1, 2, 2.5, 5, 10 times a power of ten) that cover `max` with about `want` gridlines. */
export function niceTicks(max: number, want = 3, whole = false): { max: number; values: number[] } {
  const raw = Math.max(max, 1) / want
  const power = Math.pow(10, Math.floor(Math.log10(raw)))
  const fraction = raw / power
  let step = (fraction <= 1 ? 1 : fraction <= 2 ? 2 : fraction <= 2.5 ? 2.5 : fraction <= 5 ? 5 : 10) * power
  // Counts of deals can't have a gridline at 0.5.
  if (whole) step = Math.max(1, Math.ceil(step))
  const top = Math.ceil(max / step) * step
  const values: number[] = []
  for (let value = 0; value <= top + 1e-9; value += step) values.push(Math.round(value * 100) / 100)
  return { max: top, values }
}

export type LabelPlace = 'up' | 'down' | 'upleft' | 'upright'

/**
 * Where to print the label of point `index`: above a peak, below a dip, above and to the left while the line
 * climbs through the point, above and to the right while it falls. The ends go on the side away from the line.
 */
export function labelPlace(values: readonly number[], index: number): LabelPlace {
  const value = values[index]
  const before = index > 0 ? values[index - 1] : null
  const after = index < values.length - 1 ? values[index + 1] : null
  if (before === null) return after === null || after <= value ? 'up' : 'down'
  if (after === null) return before <= value ? 'up' : 'down'
  if (before <= value && after <= value) return 'up'
  if (before >= value && after >= value) return 'down'
  return before < value ? 'upleft' : 'upright'
}

/** The text position for a label, `gap` pixels from the point at (x, y). */
export function labelAt(
  x: number,
  y: number,
  place: LabelPlace,
  gap = 16,
): { x: number; y: number; anchor: 'start' | 'middle' | 'end' } {
  if (place === 'down') return { x, y: y + gap + 10, anchor: 'middle' }
  if (place === 'upleft') return { x: x - 10, y: y - gap + 4, anchor: 'end' }
  if (place === 'upright') return { x: x + 10, y: y - gap + 4, anchor: 'start' }
  return { x, y: y - gap, anchor: 'middle' }
}

/** The points that get a printed value: every one up to `limit`, otherwise only the highest and the latest (spec 2.6). */
export function labelledPoints(values: readonly number[], limit = 6): Set<number> {
  if (values.length <= limit) return new Set(values.map((_, index) => index))
  const highest = values.indexOf(Math.max(...values))
  return new Set([highest, values.length - 1])
}
