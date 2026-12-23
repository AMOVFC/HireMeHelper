import { beforeEach, describe, expect, it, vi } from 'vitest';
import { applicationId, companyFrom, merge, toCsv, type Application } from '@/applications/log';
import { isBlocked, submitButton, watchSubmit } from '@/applications/watch';

const app = (over: Partial<Application> = {}): Application => ({
  id: 'x',
  url: 'https://a.com/1',
  site: 'a.com',
  title: 'Engineer',
  company: 'A',
  status: 'filled',
  date: '2026-12-23T15:00:00.000Z',
  ...over,
});

describe('one entry per job', () => {
  it.each([
    [
      'https://jobs.lever.co/acme/123/apply?lever-source=LinkedIn',
      'https://jobs.lever.co/acme/123',
    ],
    [
      'https://jobs.ashbyhq.com/acme/123/application?utm_source=x',
      'https://jobs.ashbyhq.com/acme/123',
    ],
    [
      'https://acme.wd5.myworkdayjobs.com/en-US/Ext/job/NYC/SWE_R1/apply/applyManually',
      'https://acme.wd5.myworkdayjobs.com/en-US/Ext/job/NYC/SWE_R1',
    ],
    [
      'https://careers-acme.icims.com/jobs/77/swe/candidate?in_iframe=1',
      'https://careers-acme.icims.com/jobs/77',
    ],
    [
      'https://job-boards.greenhouse.io/embed/job_app?token=9&for=acme&gh_src=1',
      'https://job-boards.greenhouse.io/embed/job_app?for=acme&token=9',
    ],
    ['https://acme.com/careers/?gh_jid=5&utm_medium=x#form', 'https://acme.com/careers?gh_jid=5'],
  ])('%s', (url, id) => expect(applicationId(url)).toBe(id));

  it('names the company from the address', () => {
    expect(companyFrom('https://jobs.lever.co/acme/1')).toBe('acme');
    expect(companyFrom('https://careers-acme.icims.com/jobs/1')).toBe('acme');
    expect(companyFrom('https://job-boards.greenhouse.io/embed/job_app?for=acme')).toBe('acme');
    expect(companyFrom('https://careers.acme.com/apply')).toBe('acme.com');
  });
});

describe('merge', () => {
  it('moves from filled to submitted and keeps known details', () => {
    const [a] = merge(
      [app()],
      app({ status: 'submitted', title: '', date: '2026-12-24T15:00:00Z' }),
    );
    expect(a).toMatchObject({
      status: 'submitted',
      title: 'Engineer',
      date: '2026-12-24T15:00:00Z',
    });
  });
  it('stays submitted when filled again, unless the site rejected it', () => {
    const done = [app({ status: 'submitted' })];
    expect(merge(done, app())[0]!.status).toBe('submitted');
    expect(merge(done, app(), true)[0]!.status).toBe('filled');
  });
});

describe('CSV', () => {
  it('quotes commas and defuses formulas', () => {
    const csv = toCsv([app({ title: 'Engineer, "Core"', company: '=HYPERLINK("http://x")' })]);
    expect(csv).toContain('"Engineer, ""Core"""');
    expect(csv).toContain(`"'=HYPERLINK(""http://x"")"`);
  });
});

describe('noticing Submit', () => {
  beforeEach(() => {
    document.body.innerHTML = `<form><input required id="n"><input><input>
      <button id="s"><span>Submit application</span></button><button id="a">Apply</button>
      <button id="u">Submit resume and parse</button></form><button id="lone">Apply</button>`;
  });
  const el = (id: string) => document.getElementById(id)!;

  it('knows submit buttons from others', () => {
    expect(submitButton(el('s').firstChild)?.id).toBe('s');
    expect(submitButton(el('a'))?.id).toBe('a');
    expect(submitButton(el('u'))).toBeNull();
    expect(submitButton(el('lone'))).toBeNull(); // opens the form
  });

  it('does not count a submission the browser blocks', () => {
    expect(isBlocked(el('s'))).toBe(true);
    (el('n') as HTMLInputElement).value = 'x';
    expect(isBlocked(el('s'))).toBe(false);
  });

  it('ignores clicks made by scripts', () => {
    const seen = vi.fn();
    watchSubmit(document, seen, seen);
    (el('n') as HTMLInputElement).value = 'x';
    el('s').click();
    expect(seen).not.toHaveBeenCalled();
  });
});
