import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Tooltip } from 'radix-ui'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { DataTable, type Column } from './DataTable'

type Row = { id: number; name: string }

const columns: Column<Row>[] = [
  { id: 'name', header: 'Name', sortValue: (row) => row.name, cell: (row) => row.name, nowrap: true },
  { id: 'note', header: 'Note', cell: () => 'none', align: 'right', width: '20%' },
]

function renderTable(sortId: string) {
  const onSortChange = vi.fn()
  render(
    <Tooltip.Provider>
      <MemoryRouter>
        <DataTable
          rows={[
            { id: 1, name: 'Bravo' },
            { id: 2, name: 'Alpha' },
          ]}
          columns={columns}
          getRowId={(row) => row.id}
          noun={{ one: 'thing', many: 'things' }}
          searchText={(row) => row.name}
          query=""
          onQueryChange={() => {}}
          sort={{ id: sortId, dir: 'asc' }}
          onSortChange={onSortChange}
          rowHref={(row) => `/things/${row.id}`}
          rowLabel={(row) => row.name}
          onEdit={() => {}}
          onDelete={() => {}}
          empty={null}
        />
      </MemoryRouter>
    </Tooltip.Provider>,
  )
  return onSortChange
}

describe('DataTable columns', () => {
  it('TBL-3 a column with nothing to sort by has a plain heading', () => {
    renderTable('name')
    const heading = screen.getByRole('columnheader', { name: 'Note' })
    expect(within(heading).queryByRole('button')).not.toBeInTheDocument()
    expect(heading).not.toHaveAttribute('aria-sort')
  })

  it.each(['note', 'nonsense'])('TBL-4 an address that asks to sort by "%s" keeps the rows as they came', (sortId) => {
    renderTable(sortId)
    const [, first, second] = screen.getAllByRole('row')
    expect(first).toHaveTextContent('Bravo')
    expect(second).toHaveTextContent('Alpha')
    expect(screen.getByRole('columnheader', { name: 'Name' })).toHaveAttribute('aria-sort', 'none')
  })

  it('TBL-3 a click on another column’s heading sorts it ascending first', async () => {
    const onSortChange = renderTable('note')
    await userEvent.click(screen.getByRole('button', { name: 'Name' }))
    expect(onSortChange).toHaveBeenCalledWith('name', 'asc')
  })
})
