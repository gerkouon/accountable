/** The events the Copilot streams, one JSON object a line (spec: copilot, API). */

export type ToolState = 'running' | 'done' | 'failed'
export type Outcome = 'done' | 'cancelled' | 'failed'

export type CopilotEvent =
  | { type: 'tool'; id: string; label: string; state: ToolState }
  | { type: 'proposal'; id: string; title: string; lines: string[] }
  | { type: 'outcome'; id: string; state: Outcome; message?: string }
  | { type: 'answer'; text: string }
  | { type: 'error'; message: string }
  | { type: 'messages'; messages: unknown[] }

/** Calls `onEvent` for each whole line as it arrives, however the bytes are cut up. */
export async function readEvents(response: Response, onEvent: (event: CopilotEvent) => void): Promise<void> {
  const reader = response.body!.getReader()
  const decoder = new TextDecoder()
  let text = ''
  for (;;) {
    const { done, value } = await reader.read()
    if (done) return
    text += decoder.decode(value, { stream: true })
    const lines = text.split('\n')
    text = lines.pop()!
    for (const line of lines) {
      if (line) onEvent(JSON.parse(line) as CopilotEvent)
    }
  }
}
