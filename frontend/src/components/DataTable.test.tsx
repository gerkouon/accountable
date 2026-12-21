import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Tooltip } from 'radix-ui'
import { useState } from 'react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import type { SortDir } from '../lib/table'
import { DataTable, RowLink, type Column } from './DataTable'

type Row = { id: number; name: string; amount: number | null; due: string | null; stage: string }

const ROWS: Row[] = [
  { id: 1, name: 'Bravo', amount: 10, due: '2026-03-01', stage: 'won' },
  { id: 2, name: 'alpha', amount: 9, due: null, stage: 'new' },
  { id: 3, name: 'Charlie', amount: null, due: '2026-01-15', stage: 'proposal' },
]

const columns: Column<Row>[] = [
  {
    id: 'name',
    header: 'Name',
    sortValue: (row) => row.name,
    cell: (row) => <RowLink to={`/things/${row.id}`}>{row.name}</RowLink>,
  },
  { id: 'amount', header: 'Amount', sortValue: (row) => row.amount, cell: (row) => row.amount ?? '–', align: 'right' },
  { id: 'due', header: 'Due', sortValue: (row) => row.due, cell: (row) => row.due ?? '–' },
]

function Where() {
  return <p data-testid="where">{useLocation().pathname}</p>
}

type HarnessProps = {
  rows?: Row[]
  onEdit?: (row: Row) => void
  onDelete?: (row: Row) => void
  empty?: boolean
  initialQuery?: string
  /** Starts with a filter that keeps only the rows at this stage, like the contacts' status filter. */
  initialStage?: string
  loading?: boolean
  error?: { message: string; onRetry?: () => void } | null
}

/** The page keeps the search and sort state, like the real pages do through the address. */
function Harness({
  rows = ROWS,
  onEdit = () => {},
  onDelete = () => {},
  initialQuery = '',
  initialStage = 'all',
  loading,
  error,
}: HarnessProps) {
  const [query, setQuery] = useState(initialQuery)
  const [stage, setStage] = useState(initialStage)
  const [sort, setSort] = useState<{ id: string; dir: SortDir }>({ id: 'name', dir: 'asc' })
  return (
    <Tooltip.Provider>
      <MemoryRouter>
        <Where />
        <Routes>
          <Route
            path="*"
            element={
              <DataTable
                rows={rows}
                columns={columns}
                getRowId={(row) => row.id}
                noun={{ one: 'thing', many: 'things' }}
                searchText={(row) => `${row.name} ${row.stage}`}
                filter={(row) => stage === 'all' || row.stage === stage}
                filterActive={stage !== 'all'}
                onClearFilter={() => setStage('all')}
                query={query}
                onQueryChange={setQuery}
                sort={sort}
                onSortChange={(id, dir) => setSort({ id, dir })}
                rowHref={(row) => `/things/${row.id}`}
                rowLabel={(row) => row.name}
                onEdit={onEdit}
                onDelete={onDelete}
                loading={loading}
                error={error}
                empty={<p>Nothing here yet.</p>}
              />
            }
          />
        </Routes>
      </MemoryRouter>
    </Tooltip.Provider>
  )
}

const names = () =>
  screen
    .getAllByRole('row')
    .slice(1)
    .map((row) => within(row).getAllByRole('cell')[0].textContent)

describe('DataTable', () => {
  it('TBL-1 shows the count, a search box, and edit and delete on each row', () => {
    render(<Harness />)
    expect(screen.getByText('3 things')).toBeInTheDocument()
    expect(screen.getByRole('searchbox', { name: 'Search things' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Edit Bravo' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Delete Bravo' })).toBeInTheDocument()
  })

  it('TBL-1 writes one record as "1 thing"', () => {
    render(<Harness rows={[ROWS[0]]} />)
    expect(screen.getByText('1 thing')).toBeInTheDocument()
  })

  it('TBL-1 shows "Showing 1 of 3" while a search is on', async () => {
    render(<Harness />)
    await userEvent.type(screen.getByRole('searchbox'), 'brav')
    expect(screen.getByText('Showing 1 of 3')).toBeInTheDocument()
    expect(names()).toEqual(['Bravo'])
  })

  it('TBL-3 sorts by the first column, ascending, without regard to case', () => {
    render(<Harness />)
    expect(names()).toEqual(['alpha', 'Bravo', 'Charlie'])
    expect(screen.getByRole('columnheader', { name: 'Name' })).toHaveAttribute('aria-sort', 'ascending')
  })

  it('TBL-3 a click on a heading sorts by it, and a second click reverses', async () => {
    render(<Harness />)
    await userEvent.click(screen.getByRole('button', { name: 'Name' }))
    expect(names()).toEqual(['Charlie', 'Bravo', 'alpha'])
    expect(screen.getByRole('columnheader', { name: 'Name' })).toHaveAttribute('aria-sort', 'descending')
    await userEvent.click(screen.getByRole('button', { name: 'Name' }))
    expect(names()).toEqual(['alpha', 'Bravo', 'Charlie'])
  })

  it('TBL-3 sorts numbers as numbers, and puts an empty value last both ways', async () => {
    render(<Harness />)
    await userEvent.click(screen.getByRole('button', { name: 'Amount' }))
    expect(names()).toEqual(['alpha', 'Bravo', 'Charlie'])
    await userEvent.click(screen.getByRole('button', { name: 'Amount' }))
    expect(names()).toEqual(['Bravo', 'alpha', 'Charlie'])
  })

  it('TBL-3 sorts dates, and puts an empty date last both ways', async () => {
    render(<Harness />)
    await userEvent.click(screen.getByRole('button', { name: 'Due' }))
    expect(names()).toEqual(['Charlie', 'Bravo', 'alpha'])
    await userEvent.click(screen.getByRole('button', { name: 'Due' }))
    expect(names()).toEqual(['Bravo', 'Charlie', 'alpha'])
  })

  it('TBL-2 finds a row by a word that is only in the search text', async () => {
    render(<Harness />)
    await userEvent.type(screen.getByRole('searchbox'), 'proposal')
    expect(names()).toEqual(['Charlie'])
  })

  it('QUA-6 shows the empty message when there are no records at all', () => {
    render(<Harness rows={[]} />)
    expect(screen.getByText('Nothing here yet.')).toBeInTheDocument()
    expect(screen.getByText('0 things')).toBeInTheDocument()
  })

  it('QUA-6 says nothing matches, and offers to clear the search', async () => {
    render(<Harness />)
    await userEvent.type(screen.getByRole('searchbox'), 'zzz')
    expect(screen.getByText('Nothing matches "zzz".')).toBeInTheDocument()
    expect(screen.queryByText('Nothing here yet.')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Clear search' }))
    expect(names()).toEqual(['alpha', 'Bravo', 'Charlie'])
    expect(screen.getByRole('searchbox')).toHaveValue('')
  })

  it('QUA-6 with a search and a filter both on, Clear search clears only the search, and the filter stays', async () => {
    render(<Harness initialStage="won" />)
    expect(names()).toEqual(['Bravo'])
    await userEvent.type(screen.getByRole('searchbox'), 'zzz')
    await userEvent.click(screen.getByRole('button', { name: 'Clear search' }))
    expect(screen.getByRole('searchbox')).toHaveValue('')
    expect(names()).toEqual(['Bravo'])
  })

  it('QUA-6 a filter that matches nothing says so, and Clear filter brings the rows back', async () => {
    render(<Harness rows={[ROWS[0], ROWS[1]]} initialStage="proposal" />)
    expect(screen.getByText('Nothing matches the current filter.')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Clear filter' }))
    expect(names()).toEqual(['alpha', 'Bravo'])
  })

  it('QUA-6 shows a loading state, with a message for screen readers', () => {
    render(<Harness loading />)
    expect(screen.getByRole('status', { name: 'Loading' })).toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
  })

  it('QUA-6 shows the server error with a retry', async () => {
    const onRetry = vi.fn()
    render(<Harness error={{ message: 'The server is not answering.', onRetry }} />)
    expect(screen.getByRole('alert')).toHaveTextContent('The server is not answering.')
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(onRetry).toHaveBeenCalledOnce()
  })

  it('TBL-6 a click on a row opens the record', async () => {
    render(<Harness />)
    await userEvent.click(within(screen.getAllByRole('row')[2]).getAllByRole('cell')[2])
    expect(screen.getByTestId('where')).toHaveTextContent('/things/1')
  })

  it('TBL-6 a click on the name opens the record', async () => {
    render(<Harness />)
    await userEvent.click(screen.getByRole('link', { name: 'Charlie' }))
    expect(screen.getByTestId('where')).toHaveTextContent('/things/3')
  })

  it('TBL-6 the edit and delete buttons do not open the record', async () => {
    const onEdit = vi.fn()
    const onDelete = vi.fn()
    render(<Harness onEdit={onEdit} onDelete={onDelete} />)
    await userEvent.click(screen.getByRole('button', { name: 'Edit Bravo' }))
    await userEvent.click(screen.getByRole('button', { name: 'Delete Charlie' }))
    expect(onEdit).toHaveBeenCalledWith(ROWS[0])
    expect(onDelete).toHaveBeenCalledWith(ROWS[2])
    expect(screen.getByTestId('where')).toHaveTextContent('/')
    expect(screen.getByTestId('where')).not.toHaveTextContent('/things')
  })
})
