// `npm run dev:test`: the app in test mode, at http://localhost:5373. It has sample data in a file of its own, the date
// 15 June 2026 and the stand-in sign-in, so it needs no real password and never touches real data.
import concurrently from 'concurrently'
import { rmSync } from 'node:fs'

const API_PORT = 8200
const WEB_PORT = 5373
const DATABASE = 'data/test-app.db'

// Every start is from fresh sample data.
for (const suffix of ['', '-wal', '-shm']) rmSync(`${DATABASE}${suffix}`, { force: true })

const { result } = concurrently(
  [
    {
      name: 'api',
      command: `uv run uvicorn --factory app.main:create_app --host 127.0.0.1 --port ${API_PORT}`,
      env: { ACCOUNTABLE_DB: DATABASE, ACCOUNTABLE_TEST_MODE: '1', ACCOUNTABLE_TODAY: '2026-06-15' },
    },
    {
      name: 'web',
      // --bypass-lock: Vite allows one dev server per project, and `npm run dev` may be open.
      command: `npm run dev --workspace frontend -- --port ${WEB_PORT} --strictPort --bypass-lock`,
      env: {
        ACCOUNTABLE_API_URL: `http://127.0.0.1:${API_PORT}`,
        SUPABASE_URL: `http://localhost:${WEB_PORT}/api/test`,
        SUPABASE_PUBLISHABLE_KEY: 'test-publishable-key',
      },
    },
  ],
  { killOthersOn: ['failure', 'success'], prefix: 'name' },
)
await result.catch(() => process.exit(1))
