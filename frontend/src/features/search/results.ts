import type { Found, SearchResults } from './api'

const GROUPS = [
  { key: 'organizations', title: 'Organizations' },
  { key: 'contacts', title: 'Contacts' },
  { key: 'deals', title: 'Deals' },
] as const

export type Option = Found & {
  to: string
  /** Where it comes in the whole list, which is the order the arrow keys follow. */
  position: number
}

export type OptionGroup = { title: string; options: Option[]; more: number }

/** The groups that have something in them, with every result numbered from the top of the list (SRCH-3). */
export function optionGroups(results: SearchResults): OptionGroup[] {
  let position = 0
  return GROUPS.filter(({ key }) => results[key].total > 0).map(({ key, title }) => {
    const { items, total } = results[key]
    const options = items.map((item) => ({ ...item, to: `/${key}/${item.id}`, position: position++ }))
    return { title, options, more: total - items.length }
  })
}
