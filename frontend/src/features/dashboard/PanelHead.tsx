import type { ReactNode } from 'react'

/** A panel's title and its one-line caption, with room on the right for a figure. */
export function PanelHead({ title, caption, right }: { title: string; caption: string; right?: ReactNode }) {
  return (
    <div className="mb-4 flex items-start justify-between gap-4">
      <div>
        <h2 className="type-panel-title">{title}</h2>
        <p className="type-caption text-muted">{caption}</p>
      </div>
      {right}
    </div>
  )
}
