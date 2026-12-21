// Runs every step, even when an earlier one fails, then exits 1 if any failed.
// (A plain `a && b && c` stops at the first failure and hides the rest.)
import { spawnSync } from 'node:child_process'

/** Takes a list of [label, command] pairs. */
export function runAll(steps) {
  const results = steps.map(([label, command]) => runStep(label, command))

  console.log('\n=== Summary ===')
  for (const { label, passed, seconds } of results) {
    console.log(`${passed ? 'PASSED' : 'FAILED'}  ${label} (${seconds}s)`)
  }

  const failed = results.filter((result) => !result.passed)
  if (failed.length > 0) {
    console.log(`\n${failed.length} of ${results.length} steps failed.`)
    process.exit(1)
  }
  console.log('\nAll steps passed.')
}

function runStep(label, command) {
  console.log(`\n=== ${label}: ${command} ===\n`)
  const started = Date.now()
  const run = spawnSync(command, { stdio: 'inherit', shell: true }) // one string: Node warns about an argument list with a shell
  return { label, passed: run.status === 0, seconds: Math.round((Date.now() - started) / 1000) }
}
