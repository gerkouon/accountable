import { useQuery } from '@tanstack/react-query'
import { api } from '../../api/client'

/** Whether a key is set, asked when the panel opens. */
export function useCopilotStatus() {
  return useQuery({ queryKey: ['copilot'], queryFn: () => api.get<{ ready: boolean }>('/copilot') })
}

export type Turn = { message: string } | { decision: { id: string; confirm: boolean } }

/** The browser keeps the conversation and sends it with each turn. */
export function chat(messages: unknown[], turn: Turn, signal: AbortSignal): Promise<Response> {
  return api.stream('/copilot/chat', { messages, ...turn }, signal)
}
