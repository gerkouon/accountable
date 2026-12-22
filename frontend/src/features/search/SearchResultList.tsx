import { Link } from 'react-router'
import { cn } from '../../lib/cn'
import type { Option, OptionGroup } from './results'

export const optionId = (listId: string, position: number) => `${listId}-option-${position}`

type Props = {
  id: string
  groups: OptionGroup[]
  /** The position the arrow keys are on, or -1. */
  chosen: number
  onPick: () => void
  className: string
}

/** The results, grouped. The keyboard stays in the box, which points at the chosen one (SRCH-4). */
export function SearchResultList({ id, groups, chosen, onPick, className }: Props) {
  return (
    <div
      id={id}
      role="listbox"
      aria-label="Search results"
      tabIndex={-1}
      // Pressing in the list must not take the keyboard out of the box, or the list would close before the click.
      onMouseDown={(event) => event.preventDefault()}
      className={cn('py-2', className)}
    >
      {groups.map((group) => (
        <div key={group.title} role="group" aria-labelledby={`${id}-${group.title}`}>
          <div id={`${id}-${group.title}`} role="presentation" className="type-caption px-3 pt-2 pb-1 text-muted">
            {group.title}
          </div>
          {group.options.map((option) => (
            <ResultOption
              key={option.to}
              id={optionId(id, option.position)}
              option={option}
              chosen={option.position === chosen}
              onPick={onPick}
            />
          ))}
          {group.more > 0 ? (
            <div className="type-caption px-3 pt-1 pb-1 text-muted">
              {group.more} more. Type more to narrow it down.
            </div>
          ) : null}
        </div>
      ))}
    </div>
  )
}

type OptionProps = { id: string; option: Option; chosen: boolean; onPick: () => void }

function ResultOption({ id, option, chosen, onPick }: OptionProps) {
  return (
    <Link
      id={id}
      to={option.to}
      role="option"
      aria-selected={chosen}
      tabIndex={-1}
      onClick={onPick}
      className={cn('block px-3 py-1.5 hover:bg-page', chosen && 'bg-page')}
    >
      <span className="block truncate font-semibold">{option.name}</span>
      {option.organization_name ? (
        <span className="block truncate text-[12px] leading-4 text-muted">{option.organization_name}</span>
      ) : null}
    </Link>
  )
}
