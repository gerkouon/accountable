// `npm run check` runs every check. `npm run check:quick` (--quick) leaves out the end-to-end tests.
import { markFullCheck } from './full-check-lock.mjs'
import { runAll } from './run-all.mjs'

const quick = process.argv.includes('--quick')
if (!quick) markFullCheck()

const allTests = [['Tests with coverage', 'npm test']]
const unitTests = [
  ['Backend tests with coverage', 'npm run test:backend'],
  ['Frontend tests with coverage', 'npm run test:frontend'],
]

runAll([
  ['Prettier', 'npm run format:check --workspace frontend'],
  ['ESLint', 'npm run lint --workspace frontend'],
  ['ESLint (e2e)', 'npm run lint:e2e'],
  ['ruff format', 'uv run ruff format --check backend'],
  ['ruff check', 'uv run ruff check backend'],
  ['tsc', 'npm run typecheck --workspace frontend'],
  ['ty', 'uv run ty check backend'],
  ['gitleaks (history)', 'gitleaks git --redact --no-banner .'],
  ['gitleaks (files)', 'gitleaks dir --redact --no-banner .'],
  ...(quick ? unitTests : allTests),
])
