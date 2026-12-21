import { describe, expect, it } from 'vitest'
import { OPEN_STAGES, STAGE_ORDER, isOpenStage, stageInfo, stageName } from './stages'

describe('deals/stages', () => {
  it('PIP-1 has six stages in pipeline order, four of them open', () => {
    expect(STAGE_ORDER).toEqual(['new', 'qualified', 'proposal', 'negotiation', 'won', 'lost'])
    expect(OPEN_STAGES.map((stage) => stage.name)).toEqual(['New', 'Qualified', 'Proposal', 'Negotiation'])
    expect([stageName('won'), isOpenStage('won'), isOpenStage('new')]).toEqual(['Won', false, true])
  })

  it('PIP-1 refuses a stage that does not exist', () => {
    expect(() => stageInfo('hot')).toThrow('Unknown stage: hot')
  })
})
