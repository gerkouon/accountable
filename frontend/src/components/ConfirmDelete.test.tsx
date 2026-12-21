import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { ConfirmDelete } from './ConfirmDelete'

function setup(props: Partial<Parameters<typeof ConfirmDelete>[0]> = {}) {
  const onConfirm = vi.fn()
  const onOpenChange = vi.fn()
  render(
    <ConfirmDelete
      open
      onOpenChange={onOpenChange}
      title="Delete Harbour Logistics?"
      onConfirm={onConfirm}
      {...props}
    />,
  )
  return { onConfirm, onOpenChange }
}

describe('ConfirmDelete', () => {
  it('RUL-1 shows the consequence text it is given', () => {
    setup({ consequence: "3 contacts, 2 deals and 25 activities will also be deleted. This can't be undone." })
    expect(screen.getByRole('dialog', { name: 'Delete Harbour Logistics?' })).toBeInTheDocument()
    expect(screen.getByText(/3 contacts, 2 deals and 25 activities will also be deleted/)).toBeInTheDocument()
  })

  it('RUL-1 deletes only after the person confirms', async () => {
    const { onConfirm } = setup({ consequence: "This can't be undone." })
    expect(onConfirm).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'Delete' }))
    expect(onConfirm).toHaveBeenCalledOnce()
  })

  it('RUL-1 Cancel closes without deleting', async () => {
    const { onConfirm, onOpenChange } = setup({ consequence: "This can't be undone." })
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(onOpenChange).toHaveBeenCalledWith(false)
    expect(onConfirm).not.toHaveBeenCalled()
  })

  it('RUL-1 Escape closes the dialog', async () => {
    const { onOpenChange } = setup({ consequence: "This can't be undone." })
    await userEvent.keyboard('{Escape}')
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })

  it('RUL-1 waits for the counts before it allows a delete', () => {
    setup({ loading: true })
    expect(screen.getByRole('status', { name: 'Checking what will be deleted' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Delete' })).toBeDisabled()
  })

  it('RUL-3 the blocked variant names the deals and has no delete button', () => {
    setup({
      title: 'Delete Sam Lee?',
      blocked:
        'Sam Lee is the main contact of Fleet tracking and Office fit-out. Choose another main contact on those deals first.',
    })
    expect(screen.getByText(/main contact of Fleet tracking and Office fit-out/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Close' })).toBeInTheDocument()
  })

  it('RUL-1 shows a server problem inside the dialog', () => {
    setup({ consequence: "This can't be undone.", error: 'The organization could not be deleted. Try again.' })
    expect(screen.getByRole('alert')).toHaveTextContent('The organization could not be deleted. Try again.')
  })
})
