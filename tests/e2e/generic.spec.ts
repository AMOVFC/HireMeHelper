import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { test, expect, chromium } from '@playwright/test';

const dist = fileURLToPath(new URL('../../dist', import.meta.url));
const URL_ = 'https://careers.example.com/jobs/42/apply?utm_source=x';
const FORM = `<!doctype html><h1>Rocket Engineer</h1><form>
  <label>First name <input id="first" required></label>
  <label>Last name <input id="last"></label>
  <label>Email <input id="email" type="email"></label>
  <label>Nickname <input id="nick"></label>
  <button>Submit application</button></form>
  <script>document.forms[0].addEventListener('submit', (e) => { e.preventDefault(); window.sent = true; });</script>`;

/** A site without an adapter, reached the way a user does: a click on the toolbar icon. */
test('fills an unknown site after a toolbar click, takes corrections, logs the submission', async () => {
  const context = await chromium.launchPersistentContext('', {
    channel: 'chromium',
    args: [
      `--disable-extensions-except=${dist}`,
      `--load-extension=${dist}`,
      '--enable-unsafe-extension-debugging',
    ],
  });
  context.setDefaultTimeout(8000);
  try {
    await context.route('https://careers.example.com/**', (r) =>
      r.fulfill({ contentType: 'text/html', body: FORM }),
    );
    let [worker] = context.serviceWorkers();
    worker ??= await context.waitForEvent('serviceworker');
    const id = new URL(worker.url()).host;
    await worker.evaluate(() =>
      chrome.storage.local.set({
        profile: {
          version: 1,
          contact: { firstName: 'Ada', lastName: 'Lovelace', email: 'ada@example.com' },
          legalName: { first: 'Augusta', middle: '', last: '' },
        },
      }),
    );
    const panel = await context.newPage();
    await panel.goto(`chrome-extension://${id}/src/sidepanel/index.html`);
    const page = await context.newPage();
    await page.goto(URL_);
    await page.bringToFront();

    // Before the click, Chrome keeps the extension out of this site.
    await panel.getByRole('button', { name: 'Check this page again' }).click();
    await expect(panel.getByText('Open a job application')).toBeVisible();

    const cdp = await context.browser()!.newBrowserCDPSession();
    const { targetInfos } = await cdp.send('Target.getTargets', { filter: [{ type: 'tab' }] });
    const target = targetInfos.find((t) => t.url === URL_)!;
    await cdp.send('Extensions.triggerAction', { id, targetId: target.targetId });

    await panel.getByRole('button', { name: 'Fill this application' }).click();
    await expect(page.locator('#first')).toHaveValue('Ada');
    await expect(page.locator('#email')).toHaveValue('ada@example.com');
    expect(await page.evaluate(() => 'sent' in window)).toBe(false);

    await panel.getByText('Matched 3 of 4 fields').click();
    await panel.getByLabel('Answer for First name').selectOption('Legal first name');
    await expect(panel.getByText('Click Fill again')).toBeVisible();
    await panel.getByRole('button', { name: 'Fill this application' }).click();
    await expect(page.locator('#first')).toHaveValue('Augusta');

    await page.getByRole('button', { name: 'Submit application' }).click();
    await panel.goto(`chrome-extension://${id}/src/options/index.html#applications`);
    const row = panel.getByRole('row').filter({ hasText: 'Rocket Engineer' });
    await expect(row.getByRole('combobox')).toHaveValue('submitted');
    await expect(row).toContainText('example.com');
  } finally {
    await context.close();
  }
});

test('websites cannot detect the extension by its files', () => {
  const manifest = JSON.parse(readFileSync(`${dist}/manifest.json`, 'utf-8'));
  const open = manifest.web_accessible_resources.flatMap((r: { matches: string[] }) => r.matches);
  expect(open.filter((m: string) => /\/\/\*\//.test(m))).toEqual([]);
});
