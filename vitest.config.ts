import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';

export default defineConfig({
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  test: {
    environment: 'jsdom',
    // The Workday tests wait in real time (3.5 s each), which a busy machine stretches.
    testTimeout: 15_000,
    include: ['tests/unit/**/*.test.ts'],
  },
});
