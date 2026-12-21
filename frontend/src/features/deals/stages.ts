/**
 * The six stages, their order and their colors (spec 2.6). The server owns the rules. This file holds
 * what the screens need: names, order, the usual probability for display, and the color tokens.
 */

export type StageKey = 'new' | 'qualified' | 'proposal' | 'negotiation' | 'won' | 'lost'

export type StageInfo = {
  key: StageKey
  name: string
  usualProbability: number
  open: boolean
  /** Chart marks, color squares and chip dots. */
  color: string
  /** Chip background, and the unfilled part of a pipeline bar segment. */
  tint: string
  /** The pipeline column header: a fill that carries text, so the darker pairings are used. */
  head: string
  headInk: string
  /** The count pill and plus button on the header. */
  pill: string
}

export const STAGES: readonly StageInfo[] = [
  {
    key: 'new',
    name: 'New',
    usualProbability: 5,
    open: true,
    color: 'var(--color-secondary)',
    tint: 'var(--color-tint-marigold)',
    head: 'var(--color-secondary)',
    headInk: 'var(--color-midnight)',
    pill: 'var(--color-pill-on-bright)',
  },
  {
    key: 'qualified',
    name: 'Qualified',
    usualProbability: 20,
    open: true,
    color: 'var(--color-tertiary)',
    tint: 'var(--color-tint-coral)',
    head: 'var(--color-tertiary)',
    headInk: 'var(--color-midnight)',
    pill: 'var(--color-pill-on-bright)',
  },
  {
    key: 'proposal',
    name: 'Proposal',
    usualProbability: 40,
    open: true,
    color: 'var(--color-info)',
    tint: 'var(--color-tint-cerulean)',
    head: 'var(--color-info-fill)',
    headInk: 'var(--color-white)',
    pill: 'var(--color-pill-on-deep)',
  },
  {
    key: 'negotiation',
    name: 'Negotiation',
    usualProbability: 70,
    open: true,
    color: 'var(--color-negotiation)',
    tint: 'var(--color-tint-midnight)',
    head: 'var(--color-negotiation)',
    headInk: 'var(--color-negotiation-ink)',
    pill: 'var(--color-negotiation-pill)',
  },
  {
    key: 'won',
    name: 'Won',
    usualProbability: 100,
    open: false,
    color: 'var(--color-primary)',
    tint: 'var(--color-tint-green)',
    head: 'var(--color-primary)',
    headInk: 'var(--color-midnight)',
    pill: 'var(--color-pill-on-bright)',
  },
  {
    key: 'lost',
    name: 'Lost',
    usualProbability: 0,
    open: false,
    color: 'var(--color-highlight)',
    tint: 'var(--color-tint-raspberry)',
    head: 'var(--color-highlight-fill)',
    headInk: 'var(--color-white)',
    pill: 'var(--color-pill-on-deep)',
  },
]

export const STAGE_ORDER: readonly string[] = STAGES.map((stage) => stage.key)
export const OPEN_STAGES = STAGES.filter((stage) => stage.open)

const byKey = new Map<string, StageInfo>(STAGES.map((stage) => [stage.key, stage]))

export function stageInfo(key: string): StageInfo {
  const info = byKey.get(key)
  if (!info) throw new Error(`Unknown stage: ${key}`)
  return info
}

export const stageName = (key: string) => stageInfo(key).name
export const isOpenStage = (key: string) => stageInfo(key).open
