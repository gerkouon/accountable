import { defineConfig } from '@playwright/test'

// The end-to-end tests start their own app on ports of their own, so `npm run dev` can stay running.
const API_PORT = 8100
const WEB_PORT = 5273

export default defineConfig({
  testDir: 'e2e',
  testMatch: '**/*.spec.ts',
  forbidOnly: true,
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: `http://localhost:${WEB_PORT}`,
    channel: 'chrome', // the installed Google Chrome
    viewport: { width: 1440, height: 900 },
    timezoneId: 'UTC',
    locale: 'en-US',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  webServer: [
    {
      // The first part removes the old test database, so every run starts from a missing file.
      command: `node e2e/clean-db.mjs && uv run uvicorn --factory app.main:create_app --host 127.0.0.1 --port ${API_PORT}`,
      url: `http://127.0.0.1:${API_PORT}/api/meta`,
      reuseExistingServer: false,
      timeout: 120_000,
      env: {
        ACCOUNTABLE_DB: 'e2e/.tmp/e2e.db',
        ACCOUNTABLE_TEST_MODE: '1',
        ACCOUNTABLE_TODAY: '2026-06-15',
      },
    },
    {
      // --bypass-lock: Vite allows one dev server per project, and the person may have `npm run dev` open.
      command: `npm run dev --workspace frontend -- --port ${WEB_PORT} --strictPort --bypass-lock`,
      url: `http://localhost:${WEB_PORT}`,
      reuseExistingServer: false,
      timeout: 120_000,
      env: {
        ACCOUNTABLE_API_URL: `http://127.0.0.1:${API_PORT}`,
        // The stand-in sign-in, never the real one. The environment wins over `.env`.
        SUPABASE_URL: `http://localhost:${WEB_PORT}/api/test`,
        SUPABASE_PUBLISHABLE_KEY: 'test-publishable-key',
      },
    },
  ],
})
