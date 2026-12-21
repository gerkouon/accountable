// `npm test`: run every suite and fail if any of them fails.
import { runAll } from './run-all.mjs'

runAll([
  ['Backend (pytest)', 'npm run test:backend'],
  ['Frontend (type-check and Vitest)', 'npm run test:frontend'],
  ['End to end (type-check and Playwright)', 'npm run test:e2e'],
])
