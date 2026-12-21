import { describe, expect, it } from 'vitest'
import { dealSchema, emptyDeal, toDealInput } from './schema'

const valid = { ...emptyDeal, name: 'Fleet tracking', organization_id: '3', contact_id: '7', value: '48000' }

function messages(values: Record<string, string>) {
  const result = dealSchema.safeParse({ ...valid, ...values })
  if (result.success) return {}
  return Object.fromEntries(result.error.issues.map((issue) => [String(issue.path[0]), issue.message]))
}

describe('deals/schema', () => {
  it('TBL-9 needs a name of up to 140 characters', () => {
    expect(messages({ name: '  ' })).toEqual({ name: 'Enter a name.' })
    expect(messages({ name: 'a'.repeat(140) })).toEqual({})
    expect(messages({ name: 'a'.repeat(141) })).toEqual({ name: 'Name can be up to 140 characters.' })
  })

  it('TBL-9 needs an organization and a main contact', () => {
    expect(messages({ organization_id: '' })).toEqual({ organization_id: 'Choose an organization.' })
    expect(messages({ contact_id: '' })).toEqual({ contact_id: 'Choose a main contact.' })
  })

  it('TBL-9 takes one of the six stages', () => {
    for (const stage of ['new', 'qualified', 'proposal', 'negotiation', 'won', 'lost'])
      expect(messages({ stage })).toEqual({})
    expect(messages({ stage: 'hot' })).toEqual({ stage: 'Choose a stage.' })
  })

  it('TBL-9 takes a value of whole dollars from 0 to 1,000,000,000', () => {
    expect(messages({ value: '' })).toEqual({ value: 'Enter a value of 0 or more.' })
    expect(messages({ value: '-1' })).toEqual({ value: 'Enter a value of 0 or more.' })
    expect(messages({ value: '0' })).toEqual({})
    expect(messages({ value: '1000000000' })).toEqual({})
    expect(messages({ value: '1000000001' })).toEqual({ value: 'Value can be up to USD 1,000,000,000.' })
    expect(messages({ value: '12.5' })).toEqual({ value: 'Enter a whole number of dollars.' })
    expect(messages({ value: 'lots' })).toEqual({ value: 'Enter a whole number of dollars.' })
  })

  it('TBL-9 takes a probability of whole percent from 0 to 100', () => {
    for (const probability of ['0', '5', '100']) expect(messages({ probability })).toEqual({})
    for (const probability of ['', '-1', '101', '12.5', 'high']) {
      expect(messages({ probability })).toEqual({ probability: 'Enter a probability from 0 to 100.' })
    }
  })

  it('TBL-9 takes a close date or none', () => {
    expect(messages({ close_date: '' })).toEqual({})
    expect(messages({ close_date: '2026-09-30' })).toEqual({})
    expect(messages({ close_date: '30/09/2026' })).toEqual({ close_date: 'Enter a valid date.' })
  })

  it('TBL-9 sends numbers as numbers and a blank close date as nothing', () => {
    expect(toDealInput({ ...valid, stage: 'proposal', probability: '40', close_date: '' })).toEqual({
      name: 'Fleet tracking',
      organization_id: 3,
      contact_id: 7,
      stage: 'proposal',
      value: 48000,
      probability: 40,
      close_date: null,
    })
    expect(toDealInput({ ...valid, close_date: '2026-09-30' }).close_date).toBe('2026-09-30')
  })
})
