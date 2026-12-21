import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { toast } from '../lib/toast'
import { Toaster } from './Toaster'

afterEach(() => {
  vi.useRealTimers()
  act(() => toast.clear())
})

describe('Toaster', () => {
  it('TBL-9 a confirmation goes by itself after 4 seconds', () => {
    vi.useFakeTimers()
    render(<Toaster />)
    act(() => toast.success('Organization added.'))
    expect(screen.getByText('Organization added.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Close' })).not.toBeInTheDocument()

    act(() => vi.advanceTimersByTime(4100))
    expect(screen.queryByText('Organization added.')).not.toBeInTheDocument()
  })

  it('PIP-7 an error stays until it is closed', async () => {
    render(<Toaster />)
    act(() => toast.error('The move did not go through.'))
    await userEvent.click(screen.getByRole('button', { name: 'Close' }))
    expect(screen.queryByText('The move did not go through.')).not.toBeInTheDocument()
  })
})
