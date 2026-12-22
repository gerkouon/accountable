import { describe, expect, it } from 'vitest'
import type { Deal } from '../deals/api'
import { formatDate } from '../../lib/format'
import {
  applyMove,
  boardFigures,
  columnFigures,
  expectedRevenue,
  groupByStage,
  moveMessage,
  type MoveRules,
} from './pipeline'

const TODAY = '2026-06-15'
const USUAL: Record<string, number> = { new: 5, qualified: 20, proposal: 40, negotiation: 70, won: 100, lost: 0 }
const rules: MoveRules = {
  usualProbability: (stage) => USUAL[stage],
  isClosed: (stage) => stage === 'won' || stage === 'lost',
  today: TODAY,
}

let nextId = 1
function deal(stage: string, position: number, extra: Partial<Deal> = {}): Deal {
  const id = nextId++
  return {
    id,
    organization_id: 1,
    organization_name: 'Acme',
    contact_id: 1,
    contact_name: 'Ana',
    name: `Deal ${id}`,
    stage,
    value: 1000,
    probability: USUAL[stage],
    close_date: '2026-09-01',
    position,
    created_at: '2026-01-01T00:00:00Z',
    added_by: 'Sam Lee',
    updated_at: '2026-01-01T00:00:00Z',
    ...extra,
  }
}

const ids = (deals: readonly Deal[]) => deals.map((item) => item.id)

describe('groupByStage (PIP-1)', () => {
  it('makes a column for every stage in pipeline order, empty ones included', () => {
    expect(Object.keys(groupByStage([]))).toEqual(['new', 'qualified', 'proposal', 'negotiation', 'won', 'lost'])
  })

  it('keeps the saved order in a column, whatever order the list arrives in', () => {
    const [a, b, c] = [deal('new', 2), deal('new', 0), deal('new', 1)]
    expect(ids(groupByStage([a, b, c]).new)).toEqual([b.id, c.id, a.id])
  })

  it('puts deals in their own column', () => {
    const [a, b] = [deal('proposal', 0), deal('won', 0)]
    const columns = groupByStage([a, b])
    expect([ids(columns.proposal), ids(columns.won)]).toEqual([[a.id], [b.id]])
  })
})

describe('expected revenue (RUL-10)', () => {
  it('rounds once after summing, half up', () => {
    // Each is worth 50.5. Rounded one by one they would make 102.
    const pair = [deal('new', 0, { value: 1010, probability: 5 }), deal('new', 1, { value: 1010, probability: 5 })]
    expect(expectedRevenue(pair)).toBe(101)
    expect(expectedRevenue([pair[0]])).toBe(51)
    expect(expectedRevenue([])).toBe(0)
  })
})

describe('figures (PIP-5)', () => {
  const columns = groupByStage([
    deal('new', 0, { value: 2000, probability: 5 }),
    deal('qualified', 0, { value: 4000, probability: 20 }),
    deal('negotiation', 0, { value: 10_000, probability: 70 }),
    deal('won', 0, { value: 99_000, probability: 100 }),
    deal('lost', 0, { value: 77_000, probability: 0 }),
  ])

  it('gives a column its count, value and expected revenue', () => {
    expect(columnFigures(columns.negotiation)).toEqual({ count: 1, value: 10_000, expected: 7000 })
    expect(columnFigures(columns.proposal)).toEqual({ count: 0, value: 0, expected: 0 })
  })

  it('PIP-5 counts a missing column as empty', () => {
    expect(boardFigures({})).toEqual({ openCount: 0, openValue: 0, expected: 0 })
  })

  it('counts open deals only in the two figures at the top', () => {
    expect(boardFigures(columns)).toEqual({ openCount: 3, openValue: 16_000, expected: 100 + 800 + 7000 })
  })
})

describe('applyMove (PIP-3)', () => {
  const build = () => {
    nextId = 100
    const new0 = deal('new', 0)
    const new1 = deal('new', 1)
    const new2 = deal('new', 2)
    const q0 = deal('qualified', 0)
    const q1 = deal('qualified', 1)
    return { new0, new1, new2, q0, q1, all: [new0, new1, new2, q0, q1] }
  }
  const column = (deals: readonly Deal[], stage: string) => ids(groupByStage(deals)[stage])

  it('moves a card down within its column and numbers the column again', () => {
    const { new0, new1, new2, all } = build()
    const after = applyMove(all, { id: new0.id, stage: 'new', index: 2 }, rules)
    expect(column(after, 'new')).toEqual([new1.id, new2.id, new0.id])
    expect(groupByStage(after).new.map((item) => item.position)).toEqual([0, 1, 2])
  })

  it('moves a card up, to the top, and to the bottom', () => {
    const { new0, new1, new2, all } = build()
    expect(column(applyMove(all, { id: new2.id, stage: 'new', index: 1 }, rules), 'new')).toEqual([
      new0.id,
      new2.id,
      new1.id,
    ])
    expect(column(applyMove(all, { id: new2.id, stage: 'new', index: 0 }, rules), 'new')).toEqual([
      new2.id,
      new0.id,
      new1.id,
    ])
    expect(column(applyMove(all, { id: new0.id, stage: 'new', index: 99 }, rules), 'new')).toEqual([
      new1.id,
      new2.id,
      new0.id,
    ])
  })

  it('changes only the order inside a column: no new stage, no change to a probability set by hand', () => {
    const { new0, all } = build()
    const hand = all.map((item) => (item.id === new0.id ? { ...item, probability: 33 } : item))
    const after = applyMove(hand, { id: new0.id, stage: 'new', index: 2 }, rules).find((item) => item.id === new0.id)!
    expect(after.probability).toBe(33)
    expect(after.stage).toBe('new')
    expect(after.close_date).toBe('2026-09-01')
  })

  it('moves a card to another column at any position, and numbers both columns from 0 with no gaps', () => {
    const { new0, new1, new2, q0, q1, all } = build()
    const after = applyMove(all, { id: new1.id, stage: 'qualified', index: 1 }, rules)
    expect(column(after, 'new')).toEqual([new0.id, new2.id])
    expect(column(after, 'qualified')).toEqual([q0.id, new1.id, q1.id])
    const columns = groupByStage(after)
    expect(columns.new.map((item) => item.position)).toEqual([0, 1])
    expect(columns.qualified.map((item) => item.position)).toEqual([0, 1, 2])
  })

  it('puts a card at the end when the index is past it, and into an empty column', () => {
    const { new0, q0, q1, all } = build()
    expect(column(applyMove(all, { id: new0.id, stage: 'qualified', index: 50 }, rules), 'qualified')).toEqual([
      q0.id,
      q1.id,
      new0.id,
    ])
    expect(column(applyMove(all, { id: new0.id, stage: 'proposal', index: 0 }, rules), 'proposal')).toEqual([new0.id])
  })

  it('gives a card that changes stage the new stage’s usual probability (RUL-6)', () => {
    const { new0, all } = build()
    const moved = applyMove(all, { id: new0.id, stage: 'negotiation', index: 0 }, rules).find(
      (item) => item.id === new0.id,
    )!
    expect([moved.stage, moved.probability, moved.close_date]).toEqual(['negotiation', 70, '2026-09-01'])
  })

  it('sets the close date to today at Won and at Lost (RUL-6)', () => {
    const { new0, new1, all } = build()
    const won = applyMove(all, { id: new0.id, stage: 'won', index: 0 }, rules).find((item) => item.id === new0.id)!
    const lost = applyMove(all, { id: new1.id, stage: 'lost', index: 0 }, rules).find((item) => item.id === new1.id)!
    expect([won.probability, won.close_date]).toEqual([100, TODAY])
    expect([lost.probability, lost.close_date]).toEqual([0, TODAY])
  })

  it('changes the board’s totals the moment a card drops (PIP-5)', () => {
    const { new0, all } = build()
    const big = all.map((item) => (item.id === new0.id ? { ...item, value: 5000 } : item))
    const before = boardFigures(groupByStage(big))
    const after = boardFigures(groupByStage(applyMove(big, { id: new0.id, stage: 'won', index: 0 }, rules)))
    expect(after.openValue).toBe(before.openValue - 5000)
    expect(after.openCount).toBe(before.openCount - 1)
  })

  it('leaves the list it was given alone, so keeping it is a rollback', () => {
    const { new0, all } = build()
    const snapshot = JSON.stringify(all)
    const after = applyMove(all, { id: new0.id, stage: 'won', index: 0 }, rules)
    expect(JSON.stringify(all)).toBe(snapshot)
    expect(after).not.toBe(all)
    expect(JSON.stringify(all)).not.toBe(JSON.stringify(after))
  })

  it('ignores a card that is not on the board', () => {
    const { all } = build()
    expect(applyMove(all, { id: 9999, stage: 'won', index: 0 }, rules)).toEqual(all)
  })
})

describe('moveMessage (PIP-8)', () => {
  const result = (close_date_set: boolean, became_customer: boolean) => ({
    close_date_set,
    became_customer,
    contact_name: 'Sam Lee',
    deal: { close_date: TODAY },
  })

  it('says the close date and the new customer', () => {
    expect(moveMessage('Won', result(true, true), formatDate)).toBe(
      'Moved to Won. Close date set to 15 Jun 2026. Sam Lee is now a customer.',
    )
  })

  it('says only what happened', () => {
    expect(moveMessage('Lost', result(true, false), formatDate)).toBe('Moved to Lost. Close date set to 15 Jun 2026.')
    expect(moveMessage('Won', result(false, true), formatDate)).toBe('Moved to Won. Sam Lee is now a customer.')
  })

  it('says nothing for a move that set neither', () => {
    expect(moveMessage('Qualified', result(false, false), formatDate)).toBeNull()
  })
})
