import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: 'e2e',
  testMatch: '*.e2e.ts', // kept apart from vitest's *.test.ts
  timeout: 60_000,
  use: { baseURL: 'http://localhost:4174', locale: 'en-US', serviceWorkers: 'block' },
  webServer: { command: 'npm run build && npx vite preview --port 4174 --strictPort --bypass-lock', url: 'http://localhost:4174', reuseExistingServer: !process.env.CI, timeout: 180_000 },
})
