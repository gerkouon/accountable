// Stop hook: runs `npm run check:quick` when the agent finishes a turn. Exit code 2 sends a failure
// back to the agent to fix. It does that once: on the next stop the agent is let go.
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { stripVTControlCharacters } from 'node:util'
import { isFullCheckRunning } from './full-check-lock.mjs'

const REPORT_LENGTH = 8000 // Claude Code cuts off longer hook output

const { stop_hook_active: alreadyBlocked } = JSON.parse(readFileSync(0, 'utf8'))
if (alreadyBlocked) process.exit(0)

if (isFullCheckRunning()) {
  console.error('A full check is still running. Wait for it to finish, then run npm run check:quick if you changed anything since it began.')
  process.exit(2)
}

const check = spawnSync('npm run check:quick 2>&1', {
  cwd: fileURLToPath(new URL('..', import.meta.url)),
  env: { ...process.env, NO_COLOR: '1' },
  shell: true,
  encoding: 'utf8',
  maxBuffer: 50 * 1024 * 1024,
})
if (check.status === 0) process.exit(0)

console.error(`npm run check:quick failed. Fix the cause, without weakening any rule.\n\n${report(check.stdout)}`)
process.exit(2)

/** The end of each failed step's output, or of everything when no step can be told apart. */
function report(output) {
  const text = stripVTControlCharacters(output ?? '')
  const labels = [...text.matchAll(/^FAILED {2}(.+) \(\d+s\)/gm)].map((match) => match[1])
  const sections = text.split(/^(?==== )/m)
  const failed = sections.filter((section) => labels.some((label) => section.startsWith(`=== ${label}: `)))
  if (failed.length === 0) return text.slice(-REPORT_LENGTH)
  return failed.map((section) => section.slice(-Math.floor(REPORT_LENGTH / failed.length))).join('\n')
}
