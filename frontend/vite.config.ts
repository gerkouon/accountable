import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'
import { loadEnv } from 'vite'
import { defineConfig } from 'vitest/config'

// Call 10: the proxy target is 127.0.0.1, never "localhost", which on Windows can
// resolve to an IPv6 address the server isn't listening on.
const apiTarget = process.env.ACCOUNTABLE_API_URL ?? 'http://127.0.0.1:8000'

const repoRoot = fileURLToPath(new URL('..', import.meta.url))

// The only two settings that reach the browser (RUN-7). Each is read by name, so that a secret in `.env` whose name
// also starts with SUPABASE_ can never end up in the web app.
const BROWSER_SETTINGS = ['SUPABASE_URL', 'SUPABASE_PUBLISHABLE_KEY'] as const

// Unit tests stand in for Supabase, so they never depend on what is in `.env`.
const TEST_SETTINGS = { SUPABASE_URL: 'http://supabase.test', SUPABASE_PUBLISHABLE_KEY: 'test-publishable-key' }

function browserSettings(mode: string): Record<string, string> {
  if (mode === 'test') return TEST_SETTINGS
  const found = loadEnv(mode, repoRoot, [...BROWSER_SETTINGS])
  const missing = BROWSER_SETTINGS.filter((name) => !found[name])
  if (missing.length > 0) throw new Error(`Set ${missing.join(' and ')} in .env or the environment.`)
  return found
}

export default defineConfig(({ mode }) => {
  const settings = browserSettings(mode)
  return {
    plugins: [react(), tailwindcss()],
    define: {
      __SUPABASE_URL__: JSON.stringify(settings.SUPABASE_URL.replace(/\/+$/, '')),
      __SUPABASE_PUBLISHABLE_KEY__: JSON.stringify(settings.SUPABASE_PUBLISHABLE_KEY),
    },
    server: {
      proxy: { '/api': { target: apiTarget, changeOrigin: true } },
    },
    test: {
      environment: 'jsdom',
      setupFiles: ['./src/test/setup.ts'],
      include: ['src/**/*.test.{ts,tsx}'],
      css: false,
      // Not the team's time zone, so a time shown in this computer's own zone fails a test.
      env: { TZ: 'America/New_York' },
      coverage: {
        include: ['src/**/*.{ts,tsx}'],
        exclude: ['src/**/*.test.{ts,tsx}', 'src/test/**'],
        thresholds: { lines: 80, statements: 80, functions: 80, branches: 80 },
      },
    },
  }
})
