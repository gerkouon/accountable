import { vi } from 'vitest'

export type Call = { method: string; path: string; body: Record<string, unknown> }

export const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status })

/** A response whose body can't be read, as when the connection drops half way. */
export const brokenResponse = () =>
  ({ ok: true, status: 200, text: () => Promise.reject(new TypeError('Connection lost')) }) as unknown as Response

/**
 * Stands in for the server. `reply` answers each call, with the path written without `/api`; a call it leaves unanswered
 * gets a 404. Returns the calls made so far. Undo with `vi.unstubAllGlobals()`.
 */
export function stubApi(reply: (call: Call) => Response | Promise<Response> | undefined) {
  const calls: Call[] = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const call: Call = {
        method: init?.method ?? 'GET',
        path: url.replace(/^\/api/, ''),
        body: init?.body ? JSON.parse(String(init.body)) : {},
      }
      calls.push(call)
      return (await reply(call)) ?? json({ detail: 'Not found' }, 404)
    }),
  )
  return calls
}
