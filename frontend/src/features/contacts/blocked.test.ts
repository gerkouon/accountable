import { describe, expect, it } from 'vitest'
import { blockedDeleteText } from './blocked'

describe('contacts/blocked', () => {
  it('RUL-3 names every deal, in the wording of the spec', () => {
    expect(
      blockedDeleteText('Sam Lee', [
        { id: 1, name: 'Fleet tracking' },
        { id: 2, name: 'Office fit-out' },
      ]),
    ).toBe(
      'Sam Lee is the main contact on 2 deals: Fleet tracking, Office fit-out. Change the main contact on those deals first.',
    )
  })

  it('RUL-3 says "that deal" when there is one', () => {
    expect(blockedDeleteText('Sam Lee', [{ id: 1, name: 'Fleet tracking' }])).toBe(
      'Sam Lee is the main contact on 1 deal: Fleet tracking. Change the main contact on that deal first.',
    )
  })
})
