import { createLucideIcon } from 'lucide-react'

/**
 * Mockup 2 was drawn with an earlier set of Lucide icons. Lucide 1.x redrew these six (the Deals briefcase and the coins most of all),
 * so the library's own versions do not look like the mockup. They are drawn here as the mockup draws them, and are used like any
 * Lucide icon: `size`, `className` and the color all work.
 */

/** Organizations, in the rail. */
export const OrganizationIcon = createLucideIcon('organization', [
  ['path', { d: 'M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18Z', key: 'k0' }],
  ['path', { d: 'M6 12H4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2', key: 'k1' }],
  ['path', { d: 'M18 9h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-2', key: 'k2' }],
  ['path', { d: 'M10 6h4', key: 'k3' }],
  ['path', { d: 'M10 10h4', key: 'k4' }],
  ['path', { d: 'M10 14h4', key: 'k5' }],
  ['path', { d: 'M10 18h4', key: 'k6' }],
])

/** Deals, in the rail. */
export const DealsIcon = createLucideIcon('deals', [
  ['rect', { width: '20', height: '14', x: '2', y: '7', rx: '2', ry: '2', key: 'k0' }],
  ['path', { d: 'M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16', key: 'k1' }],
])

/** A call: in the timelines, and on follow-ups. */
export const PhoneIcon = createLucideIcon('phone-call', [
  [
    'path',
    {
      d: 'M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z',
      key: 'k0',
    },
  ],
])

/** A close date, on a pipeline card. */
export const CalendarIcon = createLucideIcon('close-date', [
  ['path', { d: 'M8 2v4', key: 'k0' }],
  ['path', { d: 'M16 2v4', key: 'k1' }],
  ['rect', { width: '18', height: '18', x: '3', y: '4', rx: '2', key: 'k2' }],
  ['path', { d: 'M3 10h18', key: 'k3' }],
])

/** Money won, on the dashboard tile. */
export const CoinsIcon = createLucideIcon('coins-won', [
  ['circle', { cx: '8', cy: '8', r: '6', key: 'k0' }],
  ['path', { d: 'M18.09 10.37A6 6 0 1 1 10.34 18', key: 'k1' }],
  ['path', { d: 'M7 6h1v4', key: 'k2' }],
  ['path', { d: 'm16.71 13.88.7.71-2.82 2.82', key: 'k3' }],
])

/** A contact who became a customer, in the timelines. */
export const CustomerIcon = createLucideIcon('customer-badge', [
  [
    'path',
    {
      d: 'M3.85 8.62a4 4 0 0 1 4.78-4.77 4 4 0 0 1 6.74 0 4 4 0 0 1 4.78 4.78 4 4 0 0 1 0 6.74 4 4 0 0 1-4.77 4.78 4 4 0 0 1-6.75 0 4 4 0 0 1-4.78-4.77 4 4 0 0 1 0-6.76Z',
      key: 'k0',
    },
  ],
  ['path', { d: 'm9 12 2 2 4-4', key: 'k1' }],
])
