/**
 * The board's arithmetic, with no React and no network: which deals sit in which column, the figures in the headers, and what a
 * drop does to the list before the server has answered. The server decides every rule (RUL-6 and RUL-10). This file mirrors the
 * result, so the totals can move the moment a card drops (PIP-5), and the real answer replaces it a moment later.
 */

import type { Deal } from '../deals/api'
import { STAGES } from '../deals/stages'

/** Cards in a column keep their saved order (PIP-1). */
export function groupByStage(deals: readonly Deal[]): Record<string, Deal[]> {
  const columns: Record<string, Deal[]> = Object.fromEntries(STAGES.map((stage) => [stage.key, [] as Deal[]]))
  for (const deal of deals) columns[deal.stage]?.push(deal)
  for (const list of Object.values(columns)) list.sort((a, b) => a.position - b.position || a.id - b.id)
  return columns
}

/** RUL-10: value times probability, summed, then rounded to whole dollars once, half up. */
export function expectedRevenue(deals: readonly Pick<Deal, 'value' | 'probability'>[]): number {
  const hundredths = deals.reduce((sum, deal) => sum + deal.value * deal.probability, 0)
  return Math.floor((hundredths + 50) / 100)
}

export type ColumnFigures = { count: number; value: number; expected: number }

export function columnFigures(deals: readonly Deal[]): ColumnFigures {
  return {
    count: deals.length,
    value: deals.reduce((sum, deal) => sum + deal.value, 0),
    expected: expectedRevenue(deals),
  }
}

/** PIP-5: the two figures at the top, over the open deals of every open column. Closed columns are left out. */
export function boardFigures(columns: Record<string, readonly Deal[]>): {
  openCount: number
  openValue: number
  expected: number
} {
  const open = STAGES.filter((stage) => stage.open).flatMap((stage) => columns[stage.key] ?? [])
  return {
    openCount: open.length,
    openValue: open.reduce((sum, deal) => sum + deal.value, 0),
    expected: expectedRevenue(open),
  }
}

export type Move = { id: number; stage: string; index: number }

/** What the server will do to a deal that changes stage, as far as the card shows it (RUL-6). */
export type MoveRules = {
  usualProbability: (stage: string) => number
  isClosed: (stage: string) => boolean
  today: string
}

/**
 * The deals after a drop: the card leaves its column and goes in at `index` of the target (an index past the end goes to the end),
 * and both columns are numbered 0, 1, 2 with no gaps. A card that changes stage takes the new stage's usual probability, and a
 * close date of today at Won or Lost. A drop inside one column changes the order only. The list that came in is not changed, so
 * keeping it is a rollback.
 */
export function applyMove(deals: readonly Deal[], move: Move, rules: MoveRules): Deal[] {
  const moved = deals.find((deal) => deal.id === move.id)
  if (!moved) return [...deals]
  const columns = groupByStage(deals)
  const from = moved.stage
  const changed = from !== move.stage

  columns[from] = columns[from].filter((deal) => deal.id !== move.id)
  const target = columns[move.stage] ?? []
  const index = Math.max(0, Math.min(move.index, target.length))
  const landed: Deal = changed
    ? {
        ...moved,
        stage: move.stage,
        probability: rules.usualProbability(move.stage),
        close_date: rules.isClosed(move.stage) ? rules.today : moved.close_date,
      }
    : moved
  columns[move.stage] = [...target.slice(0, index), landed, ...target.slice(index)]

  const positions = new Map<number, { position: number; deal: Deal }>()
  for (const key of new Set([from, move.stage])) {
    columns[key].forEach((deal, position) => positions.set(deal.id, { position, deal }))
  }
  return deals.map((deal) => {
    const next = positions.get(deal.id)
    return next ? { ...next.deal, position: next.position } : deal
  })
}

/** PIP-8: the toast after a move that set a close date or made a customer, such as `Moved to Won. Close date set to 15 Jun 2026. Sam Lee is now a customer.` */
export function moveMessage(
  stageName: string,
  result: {
    close_date_set: boolean
    became_customer: boolean
    contact_name: string
    deal: { close_date: string | null }
  },
  formatDate: (value: string) => string,
): string | null {
  if (!result.close_date_set && !result.became_customer) return null
  const parts = [`Moved to ${stageName}.`]
  if (result.close_date_set && result.deal.close_date)
    parts.push(`Close date set to ${formatDate(result.deal.close_date)}.`)
  if (result.became_customer) parts.push(`${result.contact_name} is now a customer.`)
  return parts.join(' ')
}
