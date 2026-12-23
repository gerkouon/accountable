// Marks that a full check is running, so the Stop hook doesn't start a second run beside it.
// Two runs at once slow each other into test timeouts.
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const folder = new URL('../node_modules/.cache/', import.meta.url)
const lock = fileURLToPath(new URL('full-check.pid', folder))

export function markFullCheck() {
  mkdirSync(folder, { recursive: true })
  writeFileSync(lock, String(process.pid))
  process.on('exit', () => rmSync(lock, { force: true }))
}

/** A run that was killed leaves its file behind, so the process is asked for too. */
export function isFullCheckRunning() {
  try {
    process.kill(Number(readFileSync(lock, 'utf8')), 0)
    return true
  } catch {
    return false
  }
}
