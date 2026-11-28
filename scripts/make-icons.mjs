// Renders public/icons/icon-{16,32,48,128}.png from the SVG below using Playwright's Chromium.
// Run: node scripts/make-icons.mjs
import { chromium } from '@playwright/test';
import { mkdir } from 'node:fs/promises';

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">
  <rect x="4" y="4" width="120" height="120" rx="28" fill="#4f46e5"/>
  <path d="M34 66 L56 88 L96 42" fill="none" stroke="#fff" stroke-width="16"
        stroke-linecap="round" stroke-linejoin="round"/>
</svg>`;

await mkdir('public/icons', { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage();
for (const size of [16, 32, 48, 128]) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(
    `<style>html,body{margin:0;background:transparent}</style>` +
      svg.replace('<svg ', `<svg width="${size}" height="${size}" `),
  );
  await page.screenshot({ path: `public/icons/icon-${size}.png`, omitBackground: true });
}
await browser.close();
console.log('icons written to public/icons/');
