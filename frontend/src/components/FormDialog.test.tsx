import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState, type ComponentProps } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { FormDialog } from './FormDialog'

type Extra = Partial<ComponentProps<typeof FormDialog>>

/** A page that opens the dialog from a button of its own, as the real pages do. */
function Page({ removeOpener = false, ...props }: Extra & { removeOpener?: boolean }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      {removeOpener && open ? null : <button onClick={() => setOpen(true)}>Add thing</button>}
      <FormDialog
        open={open}
        onOpenChange={setOpen}
        title="Add thing"
        onSubmit={(event) => event.preventDefault()}
        {...props}
      >
        <input aria-label="Name" />
      </FormDialog>
    </>
  )
}

const open = async (props: Parameters<typeof Page>[0] = {}) => {
  const user = userEvent.setup()
  render(<Page {...props} />)
  await user.click(screen.getByRole('button', { name: 'Add thing' }))
  return user
}

describe('FormDialog', () => {
  it.each(['{Escape}', 'Cancel'])(
    'QUA-2 closing with %s gives focus back to the button that opened it',
    async (how) => {
      const user = await open()
      expect(screen.getByRole('dialog', { name: 'Add thing' })).toBeInTheDocument()
      if (how === 'Cancel') await user.click(screen.getByRole('button', { name: how }))
      else await user.keyboard(how)
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
      await vi.waitFor(() => expect(screen.getByRole('button', { name: 'Add thing' })).toHaveFocus())
    },
  )

  it('QUA-2 closes cleanly when the button that opened it is gone', async () => {
    const user = await open({ removeOpener: true })
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Add thing' })).not.toHaveFocus()
  })

  it('TBL-9 shows the description, a problem with the whole form, and its own Save label', async () => {
    await open({ description: 'Fields marked * are required.', error: 'Something went wrong.', submitLabel: 'Create' })
    expect(screen.getByText('Fields marked * are required.')).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent('Something went wrong.')
    expect(screen.getByRole('button', { name: 'Create' })).toBeEnabled()
  })

  it('TBL-9 cannot be saved or cancelled again while it is saving', async () => {
    await open({ pending: true })
    expect(screen.getByRole('button', { name: 'Saving…' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled()
  })
})
