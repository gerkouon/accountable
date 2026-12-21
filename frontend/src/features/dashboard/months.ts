import { monthWindow, type MonthBucket } from '../../lib/dates'
import type { MonthFigures } from './api'

export type MonthRow = MonthFigures & Pick<MonthBucket, 'label' | 'initial' | 'long' | 'partial'>

/** The server's months with the names the axes and tooltips need. The server decides which months, the browser only names them. */
export function nameMonths(byMonth: readonly MonthFigures[], today: string): MonthRow[] {
  const names = new Map(monthWindow(today, byMonth.length).map((bucket) => [bucket.key, bucket]))
  return byMonth.map((figures) => {
    const bucket = names.get(figures.month)
    return {
      ...figures,
      label: bucket?.label ?? figures.month,
      initial: bucket?.initial ?? figures.month.slice(-2),
      long: bucket?.long ?? figures.month,
      partial: bucket?.partial ?? false,
    }
  })
}
