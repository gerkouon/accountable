import { Search } from 'lucide-react'
import { useId, useState, type KeyboardEvent } from 'react'
import { useNavigate } from 'react-router'
import { cn } from '../../lib/cn'
import { plural } from '../../lib/format'
import { useSearch } from './api'
import { optionGroups, type OptionGroup } from './results'
import { optionId, SearchResultList } from './SearchResultList'
import { useSettled } from './useSettled'

const LABEL = 'Search organizations, contacts and deals'

/** The answer for what is in the box now, and never for what was in it a moment ago. */
function useAnswer(query: string) {
  const settled = useSettled(query)
  const search = useSearch(settled)
  const current = settled === query && query !== ''
  const results = current ? search.data : undefined
  const groups = results ? optionGroups(results) : []
  const failed = current && search.isError

  let message: string | null = null
  if (failed) message = "Search isn't working. Try again."
  else if (!results) message = 'Searching'
  else if (groups.length === 0) message = `Nothing matches "${query}".`
  return { groups: failed ? [] : groups, message }
}

/** Moves the chosen row with the arrow keys, going round at both ends. -1 is no row. */
function step(chosen: number, by: 1 | -1, count: number): number {
  if (count === 0) return -1
  if (chosen === -1) return by === 1 ? 0 : count - 1
  return (chosen + by + count) % count
}

/** The combobox of the top bar (SRCH-1 to SRCH-5). */
export function SearchBox() {
  const [text, setText] = useState('')
  const [open, setOpen] = useState(false)
  const [chosen, setChosen] = useState(-1)
  const navigate = useNavigate()
  const listId = useId()
  const query = text.trim()
  const { groups, message } = useAnswer(query)

  const showing = open && query !== ''
  const options = showing ? groups.flatMap((group) => group.options) : []
  const current = options[chosen]

  const type = (value: string) => {
    setText(value)
    setOpen(true)
    setChosen(-1)
  }
  const finish = () => type('')

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Escape') {
      setOpen(false)
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      setOpen(true)
      const next = step(chosen, event.key === 'ArrowDown' ? 1 : -1, options.length)
      setChosen(next)
      if (next >= 0) document.getElementById(optionId(listId, next))?.scrollIntoView({ block: 'nearest' })
    } else if (event.key === 'Enter' && current) {
      finish()
      void navigate(current.to)
    }
  }

  return (
    <div className="relative w-[400px]">
      <Search
        size={16}
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted"
      />
      <input
        type="text"
        inputMode="search"
        role="combobox"
        aria-label={LABEL}
        placeholder={LABEL}
        autoComplete="off"
        aria-autocomplete="list"
        aria-expanded={options.length > 0}
        aria-controls={options.length > 0 ? listId : undefined}
        aria-activedescendant={current ? optionId(listId, current.position) : undefined}
        value={text}
        onChange={(event) => type(event.target.value)}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={onKeyDown}
        className="h-10 w-full rounded-input border border-outline bg-panel pr-3 pl-9 text-[14px] leading-5 text-ink placeholder:text-muted"
      />
      {/* There while the box is in use, so that a screen reader hears what appears in it. */}
      {open ? (
        <ResultsPanel
          listId={listId}
          groups={showing ? groups : []}
          message={showing ? message : null}
          chosen={chosen}
          onPick={finish}
        />
      ) : null}
    </div>
  )
}

type PanelProps = {
  listId: string
  groups: OptionGroup[]
  message: string | null
  chosen: number
  onPick: () => void
}

function ResultsPanel({ listId, groups, message, chosen, onPick }: PanelProps) {
  const found = groups.reduce((sum, group) => sum + group.options.length + group.more, 0)
  const panel = 'absolute top-full left-0 z-10 mt-1.5 w-full overflow-auto rounded-card bg-raised shadow-lift'
  return (
    <>
      {/* With results it is out of sight and only says how many. */}
      <p role="status" className={message ? cn(panel, 'px-3 py-3 text-muted') : 'sr-only'}>
        {message ?? (found > 0 ? `${plural(found, 'result')}.` : '')}
      </p>
      {groups.length > 0 ? (
        <SearchResultList
          id={listId}
          groups={groups}
          chosen={chosen}
          onPick={onPick}
          className={cn(panel, 'max-h-[min(70vh,560px)]')}
        />
      ) : null}
    </>
  )
}
