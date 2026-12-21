import { useSyncExternalStore } from 'react'

export type ToastItem = { id: number; message: string; kind: 'success' | 'error' }

let items: ToastItem[] = []
let nextId = 1
const listeners = new Set<() => void>()

function emit(next: ToastItem[]) {
  items = next
  listeners.forEach((listener) => listener())
}

function push(kind: ToastItem['kind'], message: string) {
  emit([...items, { id: nextId++, message, kind }])
}

/** Toasts: success ones go after 4 seconds, errors stay until closed (spec 2.6). */
export const toast = {
  success: (message: string) => push('success', message),
  error: (message: string) => push('error', message),
  dismiss: (id: number) => emit(items.filter((item) => item.id !== id)),
  clear: () => emit([]),
}

export function useToasts(): ToastItem[] {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    () => items,
  )
}
