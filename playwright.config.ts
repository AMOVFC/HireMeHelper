import { defineConfig } from '@playwright/test';

// E2E tests load the built extension from dist/ (run `npm run build` first).
export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 30_000,
  retries: process.env.CI ? 1 : 0,
  use: { trace: 'on-first-retry' },
});
