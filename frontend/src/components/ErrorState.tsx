import { RotateCcw } from 'lucide-react'
import { Button } from './Button'

type Props = {
  message: string
  onRetry?: () => void
}

/** A server error shown in place of the content, never a blank page (QUA-6). */
export function ErrorState({ message, onRetry }: Props) {
  return (
    <div
      role="alert"
      className="mx-auto flex max-w-[480px] flex-col items-center gap-4 rounded-panel bg-panel px-8 py-12 text-center shadow-panel"
    >
      <p className="font-serif text-[26px] leading-8">Something went wrong</p>
      <p className="text-muted">{message}</p>
      {onRetry ? (
        <Button variant="quiet" icon={<RotateCcw size={16} aria-hidden="true" />} onClick={onRetry}>
          Try again
        </Button>
      ) : null}
    </div>
  )
}
