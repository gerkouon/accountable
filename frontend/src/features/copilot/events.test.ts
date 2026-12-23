import { describe, expect, it } from 'vitest'
import { readEvents, type CopilotEvent } from './events'

describe('the event stream', () => {
  it('CPL-3 reads events however the bytes are split', async () => {
    const bytes = new TextEncoder().encode('{"type":"answer","text":"Müller"}\n{"type":"messages","messages":[]}\n\n')
    const body = new ReadableStream({
      start(controller) {
        // One byte at a time cuts through lines, and through the two bytes of the ü.
        bytes.forEach((byte) => controller.enqueue(new Uint8Array([byte])))
        controller.close()
      },
    })
    const events: CopilotEvent[] = []

    await readEvents(new Response(body), (event) => events.push(event))

    expect(events).toEqual([
      { type: 'answer', text: 'Müller' },
      { type: 'messages', messages: [] },
    ])
  })
})
