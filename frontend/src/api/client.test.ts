import { afterEach, describe, expect, it, vi } from 'vitest'
import { json, stubApi } from '../test/stubApi'
import { ApiError, UNREACHABLE_MESSAGE, api, fieldErrorsFrom } from './client'

afterEach(() => vi.unstubAllGlobals())

const failure = async (request: Promise<unknown>) =>
  (await request.then(() => null).catch((error) => error)) as ApiError

describe('api/client', () => {
  it('RUN-3 sends what is saved as JSON, and reads the answer', async () => {
    const calls = stubApi(({ body }) => json({ saved: body }))
    await expect(api.post('/things', { name: 'A' })).resolves.toEqual({ saved: { name: 'A' } })
    await expect(api.post('/things')).resolves.toEqual({ saved: {} })
    await expect(api.patch('/things/1', { name: 'B' })).resolves.toEqual({ saved: { name: 'B' } })
    expect(calls.map((call) => call.method)).toEqual(['POST', 'POST', 'PATCH'])
  })

  it('RUL-1 a delete with nothing to say answers with nothing', async () => {
    stubApi(() => new Response(null, { status: 204 }))
    await expect(api.delete('/things/1')).resolves.toBeNull()
  })

  it('RUL-3 a refusal keeps its sentence and the deals it names', async () => {
    stubApi(() => json({ detail: 'Sam is the main contact.', deals: [{ id: 4, name: 'Fleet' }] }, 409))
    const error = await failure(api.delete('/contacts/1'))
    expect(error).toMatchObject({ status: 409, detail: 'Sam is the main contact.', unreachable: false })
    expect(error.deals).toEqual([{ id: 4, name: 'Fleet' }])
    expect(error.fieldErrors).toEqual({})
  })

  it('QUA-6 an answer that is not JSON still becomes a plain message', async () => {
    stubApi(() => new Response('<html>oops</html>', { status: 500 }))
    const error = await failure(api.get('/things'))
    expect(error.message).toBe('The request failed (500).')
    expect(error.detail).toBe('The request failed (500).')
    expect(error.deals).toEqual([])
  })

  it.each([502, 503, 504])('QUA-6 a %s from the proxy means the server cannot be reached', async (status) => {
    stubApi(() => new Response('Bad gateway', { status }))
    const error = await failure(api.get('/things'))
    expect(error.message).toBe(UNREACHABLE_MESSAGE)
    expect(error.unreachable).toBe(true)
  })

  it('TBL-9 reads a field’s first error, without the validator’s prefix', () => {
    const detail = [
      { loc: ['body', 'name'], msg: 'Value error, Enter a name.' },
      { loc: ['body', 'name'], msg: 'Too short.' },
      { loc: ['query', 'months'] },
      { loc: ['body'], msg: 'No field.' },
      { msg: 'Nowhere.' },
    ]
    expect(fieldErrorsFrom({ detail })).toEqual({ name: 'Enter a name.', months: 'Check this value.' })
    expect(fieldErrorsFrom(null)).toEqual({})
  })
})
