import type { ReactNode } from 'react'
import { usePageTitle } from '../lib/usePageTitle'

type Props = {
  title: string
  /** The line under the title, in Instrument Serif. */
  subtitle?: ReactNode
  actions?: ReactNode
  /** The tab title, when it differs from the heading. */
  documentTitle?: string
}

export function PageHeader({ title, subtitle, actions, documentTitle }: Props) {
  usePageTitle(documentTitle ?? title)
  return (
    <header className="mb-6 flex items-end justify-between gap-6">
      <div className="min-w-0">
        <h1 className="type-title">{title}</h1>
        {subtitle ? <p className="type-sub mt-0.5 text-muted">{subtitle}</p> : null}
      </div>
      {actions ? <div className="flex flex-none items-center gap-3">{actions}</div> : null}
    </header>
  )
}
