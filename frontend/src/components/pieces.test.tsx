import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { EmptyState } from './EmptyState'
import { ErrorState } from './ErrorState'
import { DateField, SelectField, TextArea, TextField } from './fields'
import { Figure, FigureTile } from './FigureTile'
import { Money } from './Money'
import { NotFoundPage } from './NotFoundPage'
import { PageHeader } from './PageHeader'
import { ProbabilityRing } from './ProbabilityRing'
import { SegmentedControl } from './SegmentedControl'
import { LoadingBlock } from './Skeleton'

describe('shared components', () => {
  it('2.5 writes an amount with its currency', () => {
    render(<Money value={48000} />)
    expect(screen.getByText('USD 48,000')).toBeInTheDocument()
  })

  it('PIP-2 shows a probability as a number, and a ring that stays between empty and full', () => {
    const { container, rerender } = render(<ProbabilityRing value={40} />)
    expect(container).toHaveTextContent('Probability 40%')
    const filled = () => Number(container.querySelectorAll('circle')[1].getAttribute('stroke-dasharray')!.split(' ')[0])
    const whole = 2 * Math.PI * 8
    expect(filled()).toBeCloseTo(whole * 0.4)
    rerender(<ProbabilityRing value={140} />)
    expect(filled()).toBeCloseTo(whole)
  })

  it('DSH-2 a figure tile has a title, the figure, a caption and a corner', () => {
    render(
      <FigureTile tone="green" title="Open pipeline" icon={<svg />} caption="22 open deals" corner={<span>trend</span>}>
        <Figure value={640000} />
      </FigureTile>,
    )
    const tile = screen.getByRole('region', { name: 'Open pipeline' })
    expect(tile).toHaveTextContent('USD 640,000')
    expect(tile).toHaveTextContent('22 open deals')
    expect(tile).toHaveTextContent('trend')
  })

  it('2.6 a page header names the browser tab after the page, or after the record', () => {
    const { rerender } = render(<PageHeader title="Contacts" />)
    expect(document.title).toBe('Contacts · Accountable')
    rerender(
      <PageHeader title="Sam" documentTitle="Sam Lee" subtitle="Buyer" actions={<button type="button">Edit</button>} />,
    )
    expect(document.title).toBe('Sam Lee · Accountable')
    expect(screen.getByText('Buyer')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Edit' })).toBeInTheDocument()
  })

  it('QUA-6 a missing page says so and links to the dashboard', () => {
    render(
      <MemoryRouter>
        <NotFoundPage />
      </MemoryRouter>,
    )
    expect(screen.getByRole('heading', { name: 'Page not found' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Go to the dashboard' })).toHaveAttribute('href', '/')
  })

  it('QUA-6 an empty screen can offer something to do', () => {
    render(<EmptyState title="No deals" action={<button type="button">Add deal</button>} />)
    expect(screen.getByText('No deals')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Add deal' })).toBeInTheDocument()
  })

  it('QUA-6 an error with nothing to retry has no button', () => {
    render(<ErrorState message="Gone." />)
    expect(screen.getByRole('alert')).toHaveTextContent('Gone.')
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })

  it('QUA-6 a loading block without blocks of its own still says it is loading', () => {
    render(<LoadingBlock />)
    expect(screen.getByRole('status', { name: 'Loading' })).toHaveTextContent('Loading…')
  })

  it('QUA-2 a field has its label, and reads its hint until there is an error to read instead', () => {
    const { rerender } = render(<TextField label="Website" hint="Such as example.com" id="site" />)
    expect(screen.getByRole('textbox', { name: 'Website' })).toHaveAccessibleDescription('Such as example.com')
    rerender(<TextField label="Website" hint="Such as example.com" id="site" error="Enter a valid web address." />)
    const field = screen.getByRole('textbox', { name: 'Website' })
    expect(field).toHaveAccessibleDescription('Enter a valid web address.')
    expect(field).toBeInvalid()
  })

  it('QUA-2 every kind of field is named, and marks a required one and an error', () => {
    render(
      <>
        <TextArea label="Notes" id="notes" required error="Too long." />
        <SelectField label="Stage" hint="Where it is" required>
          <option>New</option>
        </SelectField>
        <SelectField label="Status" id="status" error="Choose a status.">
          <option>Lead</option>
        </SelectField>
        <DateField label="Close date" />
      </>,
    )
    expect(screen.getByLabelText(/^Notes/)).toBeRequired()
    expect(screen.getByLabelText(/^Notes/)).toBeInvalid()
    expect(screen.getByRole('combobox', { name: 'Stage' })).toBeRequired()
    expect(screen.getByRole('combobox', { name: 'Stage' })).toHaveAccessibleDescription('Where it is')
    expect(screen.getByRole('combobox', { name: 'Status' })).toHaveAccessibleDescription('Choose a status.')
    expect(screen.getByLabelText('Close date')).toHaveAttribute('type', 'date')
  })

  it('DSH-1 a segmented control keeps a choice when the chosen one is pressed again', async () => {
    const onChange = vi.fn()
    render(
      <SegmentedControl
        label="Months shown"
        value="6"
        onChange={onChange}
        segments={[
          { value: '3', label: '3 months' },
          { value: '6', label: '6 months', name: 'half a year' },
        ]}
      />,
    )
    await userEvent.click(screen.getByRole('radio', { name: 'half a year' }))
    expect(onChange).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('radio', { name: '3 months' }))
    expect(onChange).toHaveBeenCalledWith('3')
  })
})
