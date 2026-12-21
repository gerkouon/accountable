import { plural } from '../../lib/format'
import type { DealRef } from './api'

/** RUL-3, in the spec's words (2.7). The server words its 409 the same way. */
export function blockedDeleteText(name: string, deals: DealRef[]): string {
  const that = deals.length === 1 ? 'that deal' : 'those deals'
  return `${name} is the main contact on ${plural(deals.length, 'deal')}: ${deals.map((deal) => deal.name).join(', ')}. Change the main contact on ${that} first.`
}
