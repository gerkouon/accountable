import { Button } from '../../components/Button'
import type { Card } from './conversation'

type Props = { card: Card; onDecide: (confirm: boolean) => void }

/** CPL-9 and CPL-10: what will happen, in the app's own words, with Confirm and Cancel. */
export function ChangeCard({ card, onDecide }: Props) {
  return (
    <div role="group" aria-label={card.title} className="rounded-card bg-tint-cerulean p-3.5">
      <p className="font-semibold break-words">{card.title}</p>
      <ul className="mt-1">
        {card.lines.map((line, index) => (
          <li key={index} className="break-words whitespace-pre-wrap">
            {line}
          </li>
        ))}
      </ul>
      <Ending card={card} onDecide={onDecide} />
    </div>
  )
}

function Ending({ card, onDecide }: Props) {
  if (card.state === 'waiting') {
    return (
      <div className="mt-3 flex gap-2">
        <Button onClick={() => onDecide(true)}>Confirm</Button>
        <Button variant="quiet" onClick={() => onDecide(false)}>
          Cancel
        </Button>
      </div>
    )
  }
  const words = { deciding: 'Working…', done: 'Done', cancelled: 'Cancelled', failed: card.message }
  return <p className="mt-2 font-semibold">{words[card.state]}</p>
}
