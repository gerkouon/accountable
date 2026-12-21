import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { Sparkline } from './Sparkline'

const endOfLine = (values: number[]) => {
  const dot = render(<Sparkline values={values} />).container.querySelector('circle')!
  return [Number(dot.getAttribute('cx')), Number(dot.getAttribute('cy'))]
}

describe('Sparkline', () => {
  it('DSH-2 ends with a dot on the latest month, higher for a bigger figure', () => {
    expect(endOfLine([0, 10])).toEqual([106, 4])
    expect(endOfLine([10, 0])).toEqual([106, 40])
  })

  it('DSH-2 stays on the baseline when nothing was won, and copes with a single month', () => {
    expect(endOfLine([0, 0])).toEqual([106, 40])
    expect(endOfLine([5])).toEqual([4, 4])
  })

  it('DSH-2 draws nothing without figures', () => {
    expect(render(<Sparkline values={[]} />).container).toBeEmptyDOMElement()
  })
})
