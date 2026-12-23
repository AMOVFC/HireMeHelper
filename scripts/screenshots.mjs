/* global chrome */
/**
 * Writes the README and Chrome Web Store screenshots (1280×800) to docs/images/, and the
 * frames for the demo GIF to test-results/demo/ (scripts/make-gif.py joins them).
 * Run `npm run build` first. The applicant and the company are made up.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const path = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url));
const dist = path('dist');
mkdirSync(path('docs/images'), { recursive: true });
mkdirSync(path('test-results/demo'), { recursive: true });

const JOB = 'https://careers.example.com/jobs/42/apply';
const FORM = `<!doctype html><meta charset="utf-8"><title>Software Engineer, New Grad</title><style>
  body{font:15px/1.4 system-ui;margin:0;color:#1d2433;background:#f4f6fa}
  header{background:#1d2b4f;color:#fff;padding:14px 48px;font-weight:600}
  form{background:#fff;margin:20px 48px;padding:20px 32px;border-radius:10px;display:grid;grid-template-columns:1fr 1fr;gap:12px 24px}
  h1{font-size:22px;margin:0;grid-column:1/-1} label{display:block;font-weight:500}
  .w{grid-column:1/-1} input:not([type=radio]),select,textarea{box-sizing:border-box;width:100%;padding:8px;margin-top:4px;font:inherit;border:1px solid #c5ccda;border-radius:6px;background:#fff}
  fieldset{border:0;padding:0;margin:0} legend{font-weight:500;padding:0} fieldset label{display:inline-block;margin-right:16px;font-weight:400}
  button{font:inherit;padding:10px 20px;border:0;border-radius:6px;background:#1d2b4f;color:#fff;justify-self:start}
</style><header>Example Rockets</header><form><h1>Software Engineer, New Grad</h1>
  <label>First name <input required></label><label>Last name <input required></label>
  <label>Email <input type="email" required></label><label>Phone <input type="tel"></label>
  <label>LinkedIn profile <input></label><label>School <input></label>
  <label>Degree <select><option value="">Select…<option>High school<option>Bachelor's Degree<option>Master's Degree</select></label>
  <label>Expected graduation date <input></label>
  <fieldset class="w"><legend>Are you authorized to work in the United States?</legend><label><input type="radio" name="a"> Yes</label><label><input type="radio" name="a"> No</label></fieldset>
  <fieldset class="w"><legend>Will you now or in the future require visa sponsorship?</legend><label><input type="radio" name="b"> Yes</label><label><input type="radio" name="b"> No</label></fieldset>
  <label class="w">Why do you want to work here? <textarea rows="3" required></textarea></label>
  <button>Submit application</button></form>`;

const profile = {
  version: 1,
  contact: {
    firstName: 'Ada',
    lastName: 'Lovelace',
    email: 'ada@example.com',
    phone: '(212) 555-0100',
    city: 'New York',
    state: 'New York',
    country: 'United States',
    linkedin: 'linkedin.com/in/ada-example',
  },
  education: [
    {
      school: 'New York University',
      degree: "Bachelor's Degree",
      major: 'Computer Science',
      gradYear: '2027-05',
      gpa: '3.8',
    },
  ],
  work: [],
  authorization: { authorizedToWork: true, needsSponsorship: false },
};
const applications = [
  ['Software Engineer, New Grad', 'Example Rockets', 'submitted', '2026-12-14'],
  ['Backend Engineer Intern', 'Sample Robotics', 'submitted', '2026-12-16'],
  ['Data Engineer, New Grad', 'Placeholder Bank', 'submitted', '2026-12-18'],
  ['Platform Engineer', 'Demo Analytics', 'filled', '2026-12-21'],
]
  .reverse()
  .map(([title, company, status, day], i) => ({
    id: `demo-${i}`,
    title,
    company,
    status,
    url: `https://careers.example.com/jobs/${i}`,
    site: 'careers.example.com',
    date: `${day}T15:00:00.000Z`,
  }));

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
  await worker.evaluate((data) => chrome.storage.local.set(data), { profile, applications });

  const panel = await context.newPage();
  await panel.setViewportSize({ width: 380, height: 800 });
  await panel.goto(`chrome-extension://${id}/src/sidepanel/index.html`);
  const page = await context.newPage();
  await page.setViewportSize({ width: 900, height: 800 });
  await page.goto(JOB);
  await page.bringToFront();
  const cdp = await context.browser().newBrowserCDPSession();
  const { targetInfos } = await cdp.send('Target.getTargets', { filter: [{ type: 'tab' }] });
  const { targetId } = targetInfos.find((t) => t.url === JOB);
  await cdp.send('Extensions.triggerAction', { id, targetId });
  const fill = panel.getByRole('button', { name: 'Fill this application' });
  await fill.waitFor();

  const canvas = await context.newPage();
  await canvas.setViewportSize({ width: 1280, height: 800 });
  /** The page and the side panel next to each other, as Chrome shows them. */
  const shoot = async (file) => {
    const [left, right] = await Promise.all([page.screenshot(), panel.screenshot()]);
    const img = (b) => `<img src="data:image/png;base64,${b.toString('base64')}">`;
    await canvas.setContent(
      `<style>body{margin:0;display:flex}img{display:block}img+img{box-shadow:-1px 0 #c5ccda}</style>${img(left)}${img(right)}`,
    );
    writeFileSync(path(file), await canvas.screenshot());
  };

  await page.bringToFront();
  await shoot('test-results/demo/1.png');
  await page.bringToFront();
  await fill.click();
  await panel.locator('.result').waitFor();
  await shoot('docs/images/fill.png');
  await shoot('test-results/demo/2.png');
  await page.bringToFront();
  await panel.getByText(/^Matched \d+ of/).click();
  await shoot('docs/images/review.png');
  await shoot('test-results/demo/3.png');

  await canvas.goto(`chrome-extension://${id}/src/options/index.html`);
  await canvas.screenshot({ path: path('docs/images/profile.png') });
  await canvas.goto(`chrome-extension://${id}/src/options/index.html#applications`);
  await canvas.getByText('Sample Robotics').scrollIntoViewIfNeeded();
  await canvas.locator('#applications').scrollIntoViewIfNeeded();
  await canvas.screenshot({ path: path('docs/images/applications.png') });
} finally {
  await context.close();
}
