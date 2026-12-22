import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { Contact } from './api'
import { StatusFilter } from './StatusFilter'

function contact(id: number, status: string): Contact {
  return {
    id,
    organization_id: 1,
    organization_name: 'Acme',
    name: `Contact ${id}`,
    job_title: null,
    email: null,
    phone: null,
    status,
    created_at: '2026-06-01T09:00:00Z',
    added_by: 'Sam Lee',
    updated_at: '2026-06-01T09:00:00Z',
  }
}

const CONTACTS = [
  contact(1, 'lead'),
  contact(2, 'lead'),
  contact(3, 'qualified'),
  contact(4, 'customer'),
  contact(5, 'customer'),
  contact(6, 'customer'),
]

describe('StatusFilter', () => {
  it('TBL-7 offers All, Lead, Qualified and Customer, each with how many contacts it has', () => {
    render(<StatusFilter contacts={CONTACTS} value="all" onChange={() => {}} />)
    const choices = screen.getAllByRole('radio').map((choice) => choice.textContent?.replace(/\s+/g, ' ').trim())
    expect(choices).toEqual(['All 6', 'Lead 2', 'Qualified 1', 'Customer 3'])
  })

  it('TBL-7 marks the chosen one', () => {
    render(<StatusFilter contacts={CONTACTS} value="qualified" onChange={() => {}} />)
    expect(screen.getByRole('radio', { name: /^Qualified/ })).toBeChecked()
    expect(screen.getByRole('radio', { name: /^All/ })).not.toBeChecked()
  })

  it('TBL-7 reports the choice, and clicking the chosen one again keeps it', async () => {
    const onChange = vi.fn()
    render(<StatusFilter contacts={CONTACTS} value="lead" onChange={onChange} />)
    await userEvent.click(screen.getByRole('radio', { name: /^Customer/ }))
    expect(onChange).toHaveBeenCalledWith('customer')
    onChange.mockClear()
    await userEvent.click(screen.getByRole('radio', { name: /^Lead/ }))
    expect(onChange).not.toHaveBeenCalled()
  })

  it('TBL-7 counts zero when nobody has the status', () => {
    render(<StatusFilter contacts={[contact(1, 'lead')]} value="all" onChange={() => {}} />)
    expect(screen.getByRole('radio', { name: /^Customer/ })).toHaveTextContent('Customer 0')
  })
})
