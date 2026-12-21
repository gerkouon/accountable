import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { toast } from '../../lib/toast'
import { renderWithProviders } from '../../test/render'
import { DeleteDeal } from './DeleteDeal'
import { makeDeal, stubServer } from './testing'

const deal = makeDeal()

function open() {
  const onClose = vi.fn()
  const user = userEvent.setup()
  renderWithProviders(<DeleteDeal deal={deal} onClose={onClose} />)
  return { user, onClose }
}

afterEach(() => {
  toast.clear()
  vi.unstubAllGlobals()
})

describe('DeleteDeal', () => {
  it('RUL-2 gives the activity count first, then deletes and says so', async () => {
    stubServer({
      'GET /api/deals/5/delete-impact': { body: { activities: 1 } },
      'DELETE /api/deals/5': { status: 204 },
    })
    const { user, onClose } = open()
    expect(await screen.findByText("1 activity will also be deleted. This can't be undone.")).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Delete' }))
    await waitFor(() => expect(onClose).toHaveBeenCalled())
    expect(await screen.findByText('Deal deleted.')).toBeInTheDocument()
  })

  it('RUL-2 says why the count could not be read', async () => {
    stubServer({ 'GET /api/deals/5/delete-impact': { status: 500, body: { detail: 'The database is busy.' } } })
    open()
    expect(await screen.findByText('The database is busy.')).toBeVisible()
  })

  it('RUL-2 keeps the dialog open and shows why a delete was refused', async () => {
    stubServer({
      'GET /api/deals/5/delete-impact': { body: { activities: 0 } },
      'DELETE /api/deals/5': { status: 409, body: { detail: 'This deal cannot be deleted now.' } },
    })
    const { user, onClose } = open()
    await screen.findByText("This can't be undone.")
    await user.click(screen.getByRole('button', { name: 'Delete' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('This deal cannot be deleted now.')
    expect(onClose).not.toHaveBeenCalled()

    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(onClose).toHaveBeenCalled()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})
