import { describe, expect, it } from 'vitest'
import { activitySchema, toActivityInput } from './schema'

// The server's time, written as UTC. The field values below are the viewer's own time, so they are built from local parts.
const now = new Date(2026, 5, 15, 9, 30).toISOString()
const local = (day: number, hour: number, minute: number) =>
  `2026-06-${String(day).padStart(2, '0')}T${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`
const valid = {
  kind: 'call',
  description: 'Talked through the quote',
  occurred_at: local(15, 9, 30),
  follow_up_date: '',
}

function messages(values: Record<string, string>) {
  const result = activitySchema(now).safeParse({ ...valid, ...values })
  if (result.success) return {}
  return Object.fromEntries(result.error.issues.map((issue) => [String(issue.path[0]), issue.message]))
}

describe('activities/schema', () => {
  it('DET-5 takes a note, a call or an email, and nothing else', () => {
    for (const kind of ['note', 'call', 'email']) expect(messages({ kind })).toEqual({})
    for (const kind of ['', 'meeting', 'stage_move']) expect(messages({ kind })).toEqual({ kind: 'Choose a type.' })
  })

  it('DET-5 needs a description of up to 2,000 characters', () => {
    expect(messages({ description: '   ' })).toEqual({ description: 'Enter a description.' })
    expect(messages({ description: 'a'.repeat(2000) })).toEqual({})
    expect(messages({ description: 'a'.repeat(2001) })).toEqual({
      description: 'Description can be up to 2,000 characters.',
    })
  })

  it('DET-5 accepts now and the past, and refuses a time in the future', () => {
    expect(messages({ occurred_at: local(15, 9, 30) })).toEqual({})
    expect(messages({ occurred_at: local(1, 8, 0) })).toEqual({})
    expect(messages({ occurred_at: local(15, 9, 31) })).toEqual({
      occurred_at: "Choose a time that isn't in the future.",
    })
    expect(messages({ occurred_at: local(16, 9, 0) })).toEqual({
      occurred_at: "Choose a time that isn't in the future.",
    })
  })

  it('DET-5 needs a time', () => {
    expect(messages({ occurred_at: '' })).toEqual({ occurred_at: 'Choose when it happened.' })
    expect(messages({ occurred_at: 'soon' })).toEqual({ occurred_at: 'Choose when it happened.' })
  })

  it('DET-5 takes a follow-up date or none, and the date can be in the past', () => {
    expect(messages({ follow_up_date: '' })).toEqual({})
    expect(messages({ follow_up_date: '2026-06-01' })).toEqual({})
    expect(messages({ follow_up_date: '2026-12-22' })).toEqual({})
    expect(messages({ follow_up_date: '22/12/2026' })).toEqual({ follow_up_date: 'Enter a valid date.' })
  })

  it('DET-5 sends a blank follow-up date as nothing, and the time as UTC', () => {
    const input = toActivityInput({ ...valid, kind: 'call', follow_up_date: '' } as never)
    expect(input.follow_up_date).toBeNull()
    expect(input.occurred_at).toBe(now.replace('.000Z', 'Z'))
    expect(toActivityInput({ ...valid, follow_up_date: '2026-06-20' } as never).follow_up_date).toBe('2026-06-20')
  })

  it('DET-7 leaves the time out when an edit did not touch it, so its seconds are kept', () => {
    expect(toActivityInput({ ...valid } as never, valid.occurred_at)).not.toHaveProperty('occurred_at')
    expect(toActivityInput({ ...valid, occurred_at: local(14, 8, 0) } as never, valid.occurred_at)).toHaveProperty(
      'occurred_at',
    )
  })
})
