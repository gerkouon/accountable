import { describe, expect, it } from 'vitest'
import { isWebAddress } from './validation'

describe('isWebAddress', () => {
  it('TBL-9 accepts an address with a query, a fragment or letters of another alphabet', () => {
    for (const address of [
      'example.com',
      'example.com?ref=1',
      'example.com#team',
      'münchen.de',
      'https://bücher.example/katalog?seite=2',
    ]) {
      expect(isWebAddress(address), address).toBe(true)
    }
    for (const address of ['not a website', 'example', 'http://', 'exa_mple.com', 'example.com ?ref=1']) {
      expect(isWebAddress(address), address).toBe(false)
    }
  })
})
