// `npm test`: run every suite, even when an earlier one fails, then exit 1 if any failed.
// (A plain `a && b && c` stops at the first failure and hides the rest.)
import { spawnSync } from 'node:child_process'

const suites = [
  ['test:backend', 'Backend (pytest)'],
  ['test:frontend', 'Frontend (type-check and Vitest)'],
  ['test:e2e', 'End to end (type-check and Playwright)'],
]

const results = []
for (const [script, label] of suites) {
  console.log(`\n=== ${label}: npm run ${script} ===\n`)
  const started = Date.now()
  const run = spawnSync(`npm run ${script}`, { stdio: 'inherit', shell: true }) // one string: Node warns about an argument list with a shell
  results.push({ label, passed: run.status === 0, seconds: Math.round((Date.now() - started) / 1000) })
}

console.log('\n=== Summary ===')
for (const { label, passed, seconds } of results) {
  console.log(`${passed ? 'PASSED' : 'FAILED'}  ${label} (${seconds}s)`)
}

const failed = results.filter((result) => !result.passed)
if (failed.length > 0) {
  console.log(`\n${failed.length} of ${results.length} suites failed.`)
  process.exit(1)
}
console.log('\nAll suites passed.')
