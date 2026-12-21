/** Contact statuses: names, order and colors (spec 2.6, concern 5). */

export type StatusKey = 'lead' | 'qualified' | 'customer'

export type StatusInfo = { key: StatusKey; name: string; color: string; tint: string }

export const STATUSES: readonly StatusInfo[] = [
  { key: 'lead', name: 'Lead', color: 'var(--color-secondary)', tint: 'var(--color-tint-marigold)' },
  { key: 'qualified', name: 'Qualified', color: 'var(--color-tertiary)', tint: 'var(--color-tint-coral)' },
  { key: 'customer', name: 'Customer', color: 'var(--color-primary)', tint: 'var(--color-tint-green)' },
]

/** The order for sorting: lead, qualified, customer (TBL-3). */
export const STATUS_ORDER: readonly string[] = STATUSES.map((status) => status.key)

const byKey = new Map<string, StatusInfo>(STATUSES.map((status) => [status.key, status]))

export function statusInfo(key: string): StatusInfo {
  const info = byKey.get(key)
  if (!info) throw new Error(`Unknown status: ${key}`)
  return info
}
