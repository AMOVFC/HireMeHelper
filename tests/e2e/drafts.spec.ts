import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test, expect, chromium } from '@playwright/test';

const root = fileURLToPath(new URL('../../', import.meta.url));
const JOB = 'https://job-boards.greenhouse.io/pdt/jobs/1';

/**
 * The whole drafting flow in Chromium: a saved Greenhouse form, a stand-in for Ollama, and
 * the real side panel and content script. Chrome's permission prompt can't be clicked from a
 * test, so this copy of the build gets the Ollama permission up front.
 */
test('drafts an answer and a cover letter, and inserts them', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'hiremehelper-'));
  cpSync(join(root, 'dist'), dir, { recursive: true });
  const manifestPath = join(dir, 'manifest.json');
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf-8'));
  manifest.host_permissions = manifest.optional_host_permissions;
  delete manifest.optional_host_permissions;
  writeFileSync(manifestPath, JSON.stringify(manifest));

  const context = await chromium.launchPersistentContext('', {
    channel: 'chromium',
    args: [`--disable-extensions-except=${dir}`, `--load-extension=${dir}`],
  });
  context.setDefaultTimeout(8000);
  try {
    const form = readFileSync(join(root, 'tests/fixtures/greenhouse/pdt-job-board.html'), 'utf-8');
    const letter = '<label for="cover_letter">Attach</label><input id="cover_letter" type="file">';
    await context.route(`${JOB}*`, (r) =>
      r.fulfill({ contentType: 'text/html', body: `${form}${letter}` }),
    );
    let reply = 'I built [ADD: a project].';
    await context.route('http://127.0.0.1:11434/api/chat', (r) =>
      r.fulfill({
        body: `${JSON.stringify({ message: { content: reply } })}\n${JSON.stringify({ done: true, done_reason: 'stop' })}\n`,
      }),
    );

    let [worker] = context.serviceWorkers();
    worker ??= await context.waitForEvent('serviceworker');
    await worker.evaluate(() =>
      chrome.storage.local.set({
        ai: { enabled: true, model: 'test' },
        profile: {
          version: 1,
          contact: { firstName: 'Ada', lastName: 'Lovelace' },
          background: 'Built a chess engine.',
        },
      }),
    );

    const panel = await context.newPage();
    await panel.goto(`chrome-extension://${new URL(worker.url()).host}/src/sidepanel/index.html`);
    const page = await context.newPage();
    await page.goto(JOB);
    await page.bringToFront();

    const question = panel.locator('article').filter({ hasText: 'why are you looking' });
    // The panel can look before the content script is ready; the user would press this too.
    await expect(async () => {
      const recheck = panel.getByRole('button', { name: 'Check this page again' });
      if (await recheck.isVisible()) await recheck.click();
      await expect(question).toBeVisible({ timeout: 500 });
    }).toPass({ timeout: 8000 });
    await question.getByRole('button', { name: 'Draft' }).click();
    // A gap keeps the draft out of the form until the user fills it in.
    const insert = question.getByRole('button', { name: 'Insert' });
    await expect(question.getByText('Fill in or remove')).toBeVisible();
    await expect(insert).toBeDisabled();
    await question.locator('textarea').fill('I built a chess engine.');
    await insert.click();
    await expect(page.locator('#question_69938694')).toHaveValue('I built a chess engine.');

    reply = 'I would like to join.';
    const cover = panel.locator('article').filter({ hasText: 'Cover letter' });
    await cover.getByRole('button', { name: 'Draft' }).click();
    await cover.getByRole('button', { name: 'Attach PDF' }).click();
    await expect(cover.getByText('Attached.')).toBeVisible();
    const name = await page
      .locator('#cover_letter')
      .evaluate((el) => (el as HTMLInputElement).files?.[0]?.name);
    expect(name).toBe('Ada_Lovelace_Cover_Letter.pdf');
  } finally {
    await context.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
