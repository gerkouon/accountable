import { describe, expect, it } from 'vitest'
import { contactSchema, emptyContact, toContactInput } from './schema'

const valid = { ...emptyContact, name: 'Ana Silva', organization_id: '3' }

function messages(values: Record<string, string>) {
  const result = contactSchema.safeParse({ ...valid, ...values })
  if (result.success) return {}
  return Object.fromEntries(result.error.issues.map((issue) => [String(issue.path[0]), issue.message]))
}

describe('contacts/schema', () => {
  it('TBL-9 needs a name of up to 120 characters', () => {
    expect(messages({ name: '  ' })).toEqual({ name: 'Enter a name.' })
    expect(messages({ name: 'a'.repeat(120) })).toEqual({})
    expect(messages({ name: 'a'.repeat(121) })).toEqual({ name: 'Name can be up to 120 characters.' })
  })

  it('TBL-9 needs an organization', () => {
    expect(messages({ organization_id: '' })).toEqual({ organization_id: 'Choose an organization.' })
  })

  it('TBL-9 limits the job title to 80 characters', () => {
    expect(messages({ job_title: 'a'.repeat(80) })).toEqual({})
    expect(messages({ job_title: 'a'.repeat(81) })).toEqual({ job_title: 'Job title can be up to 80 characters.' })
  })

  it('TBL-9 checks the email only when there is one', () => {
    expect(messages({ email: '' })).toEqual({})
    expect(messages({ email: 'ana@acme.example' })).toEqual({})
    expect(messages({ email: 'ana@acme' })).toEqual({ email: 'Enter a valid email address.' })
    expect(messages({ email: 'ana acme.example' })).toEqual({ email: 'Enter a valid email address.' })
  })

  it('TBL-9 limits the phone to 40 characters and accepts any format', () => {
    expect(messages({ phone: '+44 (0) 20 7946 0000 ext. 5' })).toEqual({})
    expect(messages({ phone: '1'.repeat(41) })).toEqual({ phone: 'Phone can be up to 40 characters.' })
  })

  it('TBL-9 takes only lead, qualified or customer', () => {
    expect(messages({ status: 'customer' })).toEqual({})
    expect(messages({ status: 'hot' })).toEqual({ status: 'Choose a status.' })
  })

  it('TBL-9 starts a new contact as a lead', () => {
    expect(emptyContact.status).toBe('lead')
  })

  it('TBL-9 sends empty text as nothing, the organization as a number, and trims the rest', () => {
    const parsed = contactSchema.parse({
      name: ' Ana ',
      organization_id: '3',
      job_title: ' Buyer ',
      email: '',
      phone: '',
      status: 'qualified',
    })
    expect(toContactInput(parsed)).toEqual({
      name: 'Ana',
      organization_id: 3,
      job_title: 'Buyer',
      email: null,
      phone: null,
      status: 'qualified',
    })
  })
})
