import { test, expect, chromium } from '@playwright/test';
import { fileURLToPath } from 'node:url';

const distPath = fileURLToPath(new URL('../../dist', import.meta.url));

// Phase 1 gate: the built extension loads unpacked and its service worker starts.
test('extension loads and registers a service worker', async () => {
  const context = await chromium.launchPersistentContext('', {
    channel: 'chromium',
    args: [`--disable-extensions-except=${distPath}`, `--load-extension=${distPath}`],
  });
  let [worker] = context.serviceWorkers();
  worker ??= await context.waitForEvent('serviceworker');
  expect(worker.url()).toMatch(/^chrome-extension:\/\//);
  await context.close();
});
