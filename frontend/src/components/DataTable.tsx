import {
  createSortedRowModel,
  rowSortingFeature,
  tableFeatures,
  useTable,
  type ColumnDef,
  type Row,
} from '@tanstack/react-table'
import { ArrowDown, ArrowUp, ArrowUpDown, Pencil, Search, Trash2 } from 'lucide-react'
import { useMemo, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router'
import { cn } from '../lib/cn'
import { plural } from '../lib/format'
import { compareValues, searchRows, sortKey, type SortDir, type SortValue } from '../lib/table'
import { Button } from './Button'
import { EmptyState } from './EmptyState'
import { ErrorState } from './ErrorState'
import { IconButton } from './IconButton'
import { Panel } from './Panel'
import { Skeleton } from './Skeleton'

// TanStack Table v9 is used here and nowhere else, so the rest of the app doesn't depend on it.
const features = tableFeatures({ rowSortingFeature, sortedRowModel: createSortedRowModel() })

export type Column<T> = {
  id: string
  header: string
  /** The value the column sorts by. Leave it out and the column can't be sorted. Empty values go last. */
  sortValue?: (row: T) => SortValue
  cell: (row: T) => ReactNode
  align?: 'left' | 'right'
  /** A CSS width such as `24%`. */
  width?: string
  /** Keep the cell on one line, as a person's name should be. The columns beside it give up the room. */
  nowrap?: boolean
}

type Props<T> = {
  rows: T[]
  columns: Column<T>[]
  getRowId: (row: T) => string | number
  /** `{ one: 'organization', many: 'organizations' }`, for the count. */
  noun: { one: string; many: string; plural?: string }
  /** Everything a row can be found by, such as a contact's name and its organization's name (TBL-2). */
  searchText: (row: T) => string
  query: string
  onQueryChange: (query: string) => void
  sort: { id: string; dir: SortDir }
  onSortChange: (id: string, dir: SortDir) => void
  /** A row click, or its name, opens the record (TBL-6). */
  rowHref: (row: T) => string
  /** The record's name, for the names of the edit and delete buttons. */
  rowLabel: (row: T) => string
  onEdit: (row: T) => void
  onDelete: (row: T) => void
  /** Another filter that works together with search, such as the contact status. */
  filter?: (row: T) => boolean
  filterActive?: boolean
  onClearFilter?: () => void
  /** Controls beside the search box. */
  toolbar?: ReactNode
  /** Shown when there are no records at all. */
  empty: ReactNode
  loading?: boolean
  error?: { message: string; onRetry?: () => void } | null
}

function sortByValue<T extends object>(a: Row<typeof features, T>, b: Row<typeof features, T>, columnId: string) {
  return compareValues(a.getValue<string | number>(columnId), b.getValue<string | number>(columnId))
}

/** A table with a count, a search box, sortable headings, and edit and delete buttons on each row (TBL-1 to TBL-6). */
export function DataTable<T extends object>({
  rows,
  columns,
  getRowId,
  noun,
  searchText,
  query,
  onQueryChange,
  sort,
  onSortChange,
  rowHref,
  rowLabel,
  onEdit,
  onDelete,
  filter,
  filterActive = false,
  onClearFilter,
  toolbar,
  empty,
  loading,
  error,
}: Props<T>) {
  const navigate = useNavigate()

  // Search and filters run in the browser over every row (TBL-5).
  const visible = useMemo(
    () => searchRows(filter ? rows.filter(filter) : rows, query, searchText),
    [rows, filter, query, searchText],
  )

  const columnDefs = useMemo<ColumnDef<typeof features, T>[]>(
    () =>
      columns.map((column) => ({
        id: column.id,
        header: column.header,
        accessorFn: (row: T) => (column.sortValue ? sortKey(column.sortValue(row)) : undefined),
        enableSorting: !!column.sortValue,
        sortFn: sortByValue,
        sortUndefined: 'last' as const,
        sortDescFirst: false,
      })),
    [columns],
  )

  const activeSort = columns.some((column) => column.id === sort.id && column.sortValue) ? sort : undefined
  const table = useTable({
    features,
    columns: columnDefs,
    data: visible,
    getRowId: (row) => String(getRowId(row)),
    // The address bar owns the sort, so Back returns to the same view (TBL-4).
    state: { sorting: activeSort ? [{ id: activeSort.id, desc: activeSort.dir === 'desc' }] : [] },
    onSortingChange: () => {},
    enableSortingRemoval: false,
  })

  const searching = query.trim() !== '' || filterActive
  const countText = searching ? `Showing ${visible.length} of ${rows.length}` : plural(rows.length, noun.one, noun.many)
  const columnById = new Map(columns.map((column) => [column.id, column]))

  function toggle(id: string) {
    onSortChange(id, sort.id === id && sort.dir === 'asc' ? 'desc' : 'asc')
  }

  if (error) return <ErrorState message={error.message} onRetry={error.onRetry} />

  return (
    <Panel className="overflow-clip p-0">
      <div className="flex flex-wrap items-center gap-3 px-6 pt-5 pb-4">
        <div className="relative w-[320px] max-w-full">
          <Search
            size={16}
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted"
          />
          <input
            type="search"
            value={query}
            onChange={(event) => onQueryChange(event.target.value)}
            placeholder={`Search ${noun.many}`}
            aria-label={`Search ${noun.many}`}
            className="h-10 w-full rounded-input border border-outline bg-panel pr-3 pl-9 text-[14px] leading-5 text-ink placeholder:text-muted"
          />
        </div>
        {toolbar}
        <p aria-live="polite" className="mono ml-auto text-[13px] leading-5 text-muted">
          {loading ? '' : countText}
        </p>
      </div>

      {loading ? (
        <div role="status" aria-label="Loading" className="grid gap-3 px-6 pb-6">
          {[0, 1, 2, 3, 4].map((index) => (
            <Skeleton key={index} className="h-9" />
          ))}
          <span className="sr-only">Loading…</span>
        </div>
      ) : rows.length === 0 ? (
        empty
      ) : visible.length === 0 ? (
        <EmptyState title="No matches">
          {query.trim() ? <>{`Nothing matches "${query.trim()}".`}</> : <>Nothing matches the current filter.</>}
          <div className="mt-3">
            <Button
              variant="quiet"
              onClick={() => {
                // One thing at a time: the button says what it clears. Both would write the address twice, and the second write wins.
                if (query.trim()) onQueryChange('')
                else onClearFilter?.()
              }}
            >
              {query.trim() ? 'Clear search' : 'Clear filter'}
            </Button>
          </div>
        </EmptyState>
      ) : (
        // Beside the Copilot panel a wide table scrolls sideways in its card. Only then, as a box that scrolls stops the header
        // from staying put while the window scrolls.
        <div className="@max-[1000px]:overflow-x-auto">
          <table className="w-full border-collapse text-left text-[14px] leading-5">
            <caption className="sr-only">
              {plural(visible.length, noun.one, noun.many)}, sorted by {columnById.get(sort.id)?.header ?? 'name'}
            </caption>
            <thead>
              {table.getHeaderGroups().map((group) => (
                <tr key={group.id}>
                  {group.headers.map((header) => {
                    const column = columnById.get(header.column.id)!
                    const sorted = header.column.getIsSorted()
                    const right = column.align === 'right'
                    return (
                      <th
                        key={header.id}
                        scope="col"
                        aria-sort={
                          sorted === 'asc'
                            ? 'ascending'
                            : sorted === 'desc'
                              ? 'descending'
                              : column.sortValue
                                ? 'none'
                                : undefined
                        }
                        style={{ width: column.width }}
                        className="sticky top-0 z-10 h-9 bg-panel px-3 py-0 align-middle whitespace-nowrap shadow-[inset_0_-1px_0_var(--color-divider)] first:pl-6 @max-[1000px]:px-1.5 @max-[1000px]:first:pl-4"
                      >
                        {column.sortValue ? (
                          <button
                            type="button"
                            onClick={() => toggle(column.id)}
                            className={cn(
                              // Full width, so right-aligned columns end where their numbers end. The arrow sits on the
                              // far side of the heading and never moves the text.
                              'group type-th flex w-full items-center gap-1.5 rounded text-muted hover:text-ink',
                              right && 'flex-row-reverse',
                              sorted && 'text-ink',
                            )}
                          >
                            {column.header}
                            {sorted === 'asc' ? (
                              <ArrowUp size={14} aria-hidden="true" />
                            ) : sorted === 'desc' ? (
                              <ArrowDown size={14} aria-hidden="true" />
                            ) : (
                              <ArrowUpDown
                                size={14}
                                aria-hidden="true"
                                className="opacity-0 group-hover:opacity-70 group-focus-visible:opacity-70"
                              />
                            )}
                          </button>
                        ) : (
                          <span className={cn('type-th text-muted', right && 'block text-right')}>{column.header}</span>
                        )}
                      </th>
                    )
                  })}
                  <th
                    scope="col"
                    className="sticky top-0 z-10 h-9 w-[88px] bg-panel pr-6 pl-3 @max-[1000px]:w-[72px] @max-[1000px]:pr-2 @max-[1000px]:pl-1 shadow-[inset_0_-1px_0_var(--color-divider)]"
                  >
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              ))}
            </thead>
            <tbody>
              {table.getRowModel().rows.map((tableRow, index) => {
                const row = tableRow.original
                const label = rowLabel(row)
                return (
                  <tr
                    key={tableRow.id}
                    onClick={(event) => {
                      // The name link, the edit button and the delete button do their own thing.
                      if ((event.target as HTMLElement).closest('a, button')) return
                      void navigate(rowHref(row))
                    }}
                    className={cn(
                      'h-[52px] cursor-pointer transition-colors duration-100 hover:bg-page',
                      index > 0 && 'shadow-[inset_0_1px_0_var(--color-divider)]',
                    )}
                  >
                    {columns.map((column) => (
                      <td
                        key={column.id}
                        className={cn(
                          'px-3 py-0 align-middle first:pl-6 @max-[1000px]:px-1.5 @max-[1000px]:first:pl-4',
                          column.align === 'right' && 'text-right',
                          column.nowrap && 'whitespace-nowrap',
                        )}
                      >
                        {column.cell(row)}
                      </td>
                    ))}
                    <td className="pr-6 pl-3 align-middle @max-[1000px]:pr-2 @max-[1000px]:pl-1">
                      <div className="flex justify-end gap-1">
                        <IconButton label={`Edit ${label}`} onClick={() => onEdit(row)}>
                          <Pencil size={16} aria-hidden="true" />
                        </IconButton>
                        <IconButton label={`Delete ${label}`} onClick={() => onDelete(row)}>
                          <Trash2 size={16} aria-hidden="true" />
                        </IconButton>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  )
}

/** The name in a row: bold Midnight, underlined on hover. A link, so the keyboard reaches it too. */
export function RowLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link to={to} className="font-semibold text-ink hover:underline">
      {children}
    </Link>
  )
}
