import { useEffect, useState } from 'react'

/** `value` once it has stopped changing for a moment, so that typing a word doesn't ask for each letter. */
export function useSettled(value: string, pauseInMs = 200): string {
  const [settled, setSettled] = useState(value)
  useEffect(() => {
    const timer = window.setTimeout(() => setSettled(value), pauseInMs)
    return () => window.clearTimeout(timer)
  }, [value, pauseInMs])
  return settled
}
