/**
 * The six stages, their order and their colors (spec 2.6). The server owns the rules. This file holds
 * what the screens need: names, order, the usual probability for display, and the brand colors.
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
    color: '#FFC145',
    tint: '#FFF5E1',
    head: '#FFC145',
    headInk: '#073B4C',
    pill: 'rgb(255 255 255 / 0.4)',
  },
  {
    key: 'qualified',
    name: 'Qualified',
    usualProbability: 20,
    open: true,
    color: '#F78C6B',
    tint: '#FEEDE7',
    head: '#F78C6B',
    headInk: '#073B4C',
    pill: 'rgb(255 255 255 / 0.4)',
  },
  {
    key: 'proposal',
    name: 'Proposal',
    usualProbability: 40,
    open: true,
    color: '#118AB2',
    tint: '#D9ECF3',
    head: '#107EA3',
    headInk: '#FFFFFF',
    pill: 'rgb(7 59 76 / 0.3)',
  },
  {
    key: 'negotiation',
    name: 'Negotiation',
    usualProbability: 70,
    open: true,
    color: '#073B4C',
    tint: '#E1E7EA',
    head: '#073B4C',
    headInk: '#FFFFFF',
    pill: 'rgb(255 255 255 / 0.2)',
  },
  {
    key: 'won',
    name: 'Won',
    usualProbability: 100,
    open: false,
    color: '#06D6A0',
    tint: '#D7F8F0',
    head: '#06D6A0',
    headInk: '#073B4C',
    pill: 'rgb(255 255 255 / 0.4)',
  },
  {
    key: 'lost',
    name: 'Lost',
    usualProbability: 0,
    open: false,
    color: '#EF476F',
    tint: '#FCE2E8',
    head: '#CC456A',
    headInk: '#FFFFFF',
    pill: 'rgb(7 59 76 / 0.3)',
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
