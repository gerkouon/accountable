import { describe, expect, it } from 'vitest'
import { emptyOrganization, organizationSchema, toOrganizationInput } from './schema'

const valid = { ...emptyOrganization, name: 'Harbour Logistics' }

function messages(values: Record<string, string>) {
  const result = organizationSchema.safeParse({ ...valid, ...values })
  if (result.success) return {}
  return Object.fromEntries(result.error.issues.map((issue) => [String(issue.path[0]), issue.message]))
}

describe('organizations/schema', () => {
  it('TBL-9 needs a name', () => {
    expect(messages({ name: '' })).toEqual({ name: 'Enter a name.' })
    expect(messages({ name: '   ' })).toEqual({ name: 'Enter a name.' })
  })

  it('TBL-9 allows a name of up to 120 characters', () => {
    expect(messages({ name: 'a'.repeat(120) })).toEqual({})
    expect(messages({ name: 'a'.repeat(121) })).toEqual({ name: 'Name can be up to 120 characters.' })
  })

  it('TBL-9 checks the website only when there is one', () => {
    expect(messages({ website: '' })).toEqual({})
    expect(messages({ website: 'example.com' })).toEqual({})
    expect(messages({ website: 'https://www.example.com/about' })).toEqual({})
    expect(messages({ website: 'not a site' })).toEqual({ website: 'Enter a valid web address.' })
    expect(messages({ website: 'example' })).toEqual({ website: 'Enter a valid web address.' })
  })

  it('TBL-9 limits the industry to 60 characters', () => {
    expect(messages({ industry: 'a'.repeat(60) })).toEqual({})
    expect(messages({ industry: 'a'.repeat(61) })).toEqual({ industry: 'Industry can be up to 60 characters.' })
  })

  it('TBL-9 limits the notes to 5,000 characters', () => {
    expect(messages({ notes: 'a'.repeat(5000) })).toEqual({})
    expect(messages({ notes: 'a'.repeat(5001) })).toEqual({ notes: 'Notes can be up to 5,000 characters.' })
  })

  it('TBL-9 sends empty text as nothing, and trims the rest', () => {
    const parsed = organizationSchema.parse({ name: '  Harbour  ', website: '', industry: ' Logistics ', notes: '' })
    expect(toOrganizationInput(parsed)).toEqual({ name: 'Harbour', website: null, industry: 'Logistics', notes: null })
  })
})
