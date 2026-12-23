/** A thin wrapper on `fetch` for `/api`. Every call carries the sign-in, and every error becomes an `ApiError`. */
import { SIGN_IN_UNREACHABLE, accessToken, currentSignIn, endSession } from '../features/auth/session'

export const UNREACHABLE_MESSAGE = "Can't reach the Accountable server. Check that it is running, then reload."

export class ApiError extends Error {
  readonly status: number
  readonly body: unknown

  constructor(status: number, message: string, body: unknown = null) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.body = body
  }

  /** True when the server could not be reached at all. */
  get unreachable() {
    return this.status === 0
  }

  /** The `detail` text of a 409 or 404, such as the delete block wording. */
  get detail(): string {
    const detail = (this.body as { detail?: unknown } | null)?.detail
    return typeof detail === 'string' ? detail : this.message
  }

  /** The records a 409 names, for example the deals that block a delete. */
  get deals(): { id: number; name: string }[] {
    const deals = (this.body as { deals?: unknown } | null)?.deals
    return Array.isArray(deals) ? (deals as { id: number; name: string }[]) : []
  }

  /** A 422 in FastAPI's shape, as `{ field: message }`. The first message for a field wins. */
  get fieldErrors(): Record<string, string> {
    return fieldErrorsFrom(this.body)
  }
}

export function fieldErrorsFrom(body: unknown): Record<string, string> {
  const detail = (body as { detail?: unknown } | null)?.detail
  const result: Record<string, string> = {}
  if (!Array.isArray(detail)) return result
  for (const item of detail as { loc?: unknown[]; msg?: string }[]) {
    const path = (item.loc ?? []).filter((part) => part !== 'body' && part !== 'query')
    const field = path.join('.')
    if (field && !(field in result)) result[field] = (item.msg ?? 'Check this value.').replace(/^Value error, /, '')
  }
  return result
}

/** A sign-in that can't be renewed just now is the sign-in service's fault, and the message says so. */
async function bearerToken(): Promise<string | undefined> {
  try {
    return await accessToken()
  } catch {
    throw new ApiError(0, SIGN_IN_UNREACHABLE)
  }
}

async function send(method: string, path: string, body?: unknown, signal?: AbortSignal): Promise<Response> {
  const headers: Record<string, string> = {}
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  const token = await bearerToken()
  if (token) headers.Authorization = `Bearer ${token}`
  try {
    return await fetch(`/api${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal,
    })
  } catch {
    throw new ApiError(0, UNREACHABLE_MESSAGE)
  }
}

/** Sends a call, and ends the sign-in if the server refuses it. */
async function sendSignedIn(method: string, path: string, body?: unknown, signal?: AbortSignal): Promise<Response> {
  const signIn = currentSignIn()
  const response = await send(method, path, body, signal)
  if (response.status === 401) await endSession(signIn)
  return response
}

async function parsedBody(response: Response): Promise<unknown> {
  const text = await response.text()
  if (!text) return null
  try {
    return JSON.parse(text)
  } catch {
    return text
  }
}

function failure(status: number, body: unknown): ApiError {
  // A proxy with no server behind it answers 502 or 504 with plain text.
  if (status === 502 || status === 503 || status === 504) return new ApiError(0, UNREACHABLE_MESSAGE, body)
  const detail = (body as { detail?: unknown } | null)?.detail
  return new ApiError(status, typeof detail === 'string' ? detail : `The request failed (${status}).`, body)
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const response = await sendSignedIn(method, path, body)
  const parsed = await parsedBody(response)
  if (!response.ok) throw failure(response.status, parsed)
  return parsed as T
}

/** A call whose answer is read as it arrives. The same sign-in and errors as every other call. */
async function stream(path: string, body: unknown, signal: AbortSignal): Promise<Response> {
  const response = await sendSignedIn('POST', path, body, signal)
  if (!response.ok) throw failure(response.status, await parsedBody(response))
  return response
}

export const api = {
  stream,
  get: <T>(path: string) => request<T>('GET', path),
  post: <T>(path: string, body?: unknown) => request<T>('POST', path, body ?? {}),
  patch: <T>(path: string, body: unknown) => request<T>('PATCH', path, body),
  delete: <T = void>(path: string) => request<T>('DELETE', path),
}
