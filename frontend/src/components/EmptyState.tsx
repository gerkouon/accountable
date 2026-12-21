import type { ReactNode } from 'react'

type Props = {
  title: string
  children?: ReactNode
  action?: ReactNode
}

/** A plain message for a screen with nothing to show (QUA-6). The heading is Instrument Serif. */
export function EmptyState({ title, children, action }: Props) {
  return (
    <div className="flex flex-col items-center gap-3 px-6 py-14 text-center">
      <p className="font-serif text-[26px] leading-8 text-ink">{title}</p>
      {children ? <div className="max-w-[420px] text-muted">{children}</div> : null}
      {action ? <div className="mt-1">{action}</div> : null}
    </div>
  )
}
