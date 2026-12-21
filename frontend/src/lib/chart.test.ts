import { describe, expect, it } from 'vitest'
import { labelAt, labelPlace, labelledPoints, niceTicks } from './chart'

describe('niceTicks', () => {
  it('DSH-3 covers the largest value with round steps', () => {
    expect(niceTicks(132_700, 3)).toEqual({ max: 150_000, values: [0, 50_000, 100_000, 150_000] })
    expect(niceTicks(3, 3, true)).toEqual({ max: 3, values: [0, 1, 2, 3] })
  })

  it('DSH-3 never puts a gridline between whole deals', () => {
    expect(niceTicks(1, 3, true).values).toEqual([0, 1])
    expect(niceTicks(2, 3, true).values).toEqual([0, 1, 2])
    expect(niceTicks(7, 3, true).values.every(Number.isInteger)).toBe(true)
  })

  it('DSH-3 still gives a scale when everything is zero', () => {
    expect(niceTicks(0, 3, true).values[0]).toBe(0)
  })
})

describe('labelPlace (DSH-3: labels never sit on the line)', () => {
  const values = [31_000, 62_400, 47_100, 86_700, 132_700, 54_800]

  it('puts a label above a peak and below a dip', () => {
    expect(labelPlace(values, 1)).toBe('up')
    expect(labelPlace(values, 4)).toBe('up')
    expect(labelPlace(values, 2)).toBe('down')
  })

  it('puts a label above and to the side the line is lower on while it climbs or falls through the point', () => {
    expect(labelPlace([1, 2, 3], 1)).toBe('upleft')
    expect(labelPlace([3, 2, 1], 1)).toBe('upright')
  })

  it('puts an end label on the side away from the line', () => {
    expect(labelPlace(values, 0)).toBe('down') // the line climbs away from the first point
    expect(labelPlace(values, 5)).toBe('down') // and falls into the last one
    expect(labelPlace([5, 1], 0)).toBe('up')
    expect(labelPlace([1, 5], 1)).toBe('up')
  })

  it('handles one point and a flat line', () => {
    expect(labelPlace([4], 0)).toBe('up')
    expect(labelPlace([4, 4, 4], 1)).toBe('up')
  })
})

describe('labelAt', () => {
  it('DSH-3 anchors the text so it extends away from the line', () => {
    expect(labelAt(100, 100, 'up')).toEqual({ x: 100, y: 84, anchor: 'middle' })
    expect(labelAt(100, 100, 'down')).toEqual({ x: 100, y: 126, anchor: 'middle' })
    expect(labelAt(100, 100, 'upleft').anchor).toBe('end')
    expect(labelAt(100, 100, 'upright').anchor).toBe('start')
  })
})

describe('labelledPoints (spec 2.6)', () => {
  it('DSH-3 labels every point up to six months', () => {
    expect([...labelledPoints([1, 2, 3, 4, 5, 6])]).toEqual([0, 1, 2, 3, 4, 5])
    expect([...labelledPoints([1, 2, 3])]).toEqual([0, 1, 2])
  })

  it('DSH-3 labels only the highest and the latest with twelve months', () => {
    const values = [1, 2, 9, 3, 4, 5, 6, 7, 8, 2, 3, 4]
    expect([...labelledPoints(values)].sort((a, b) => a - b)).toEqual([2, 11])
  })

  it('DSH-3 labels once when the latest is also the highest', () => {
    const values = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]
    expect([...labelledPoints(values)]).toEqual([11])
  })
})
