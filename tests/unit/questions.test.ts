import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ashby } from '@/adapters/ashby';
import { greenhouse } from '@/adapters/greenhouse';
import { lever } from '@/adapters/lever';
import type { Adapter } from '@/adapters/types';
import { workday } from '@/adapters/workday';
import { findJob, htmlToText, jobIn, postingUrl } from '@/apply/job';
import { attachCoverLetter, findQuestions, insertAnswer } from '@/apply/questions';
import { emptyProfile } from '@/core/profile';

const load = (path: string) => {
  document.documentElement.innerHTML = readFileSync(
    resolve(process.cwd(), 'tests/fixtures', path),
    'utf-8',
  );
};
const find = (a: Adapter, p = emptyProfile()) => findQuestions(a, document, p);
const area = (label: string, attrs = '') => `<label for="q1">${label}</label>
  <div class="field-wrapper"><textarea id="q1" ${attrs}></textarea></div>`;

afterEach(() => vi.unstubAllGlobals());

describe('finding open questions', () => {
  it.each([
    ['greenhouse/pdt-job-board.html', greenhouse, 2],
    ['ashby/etched.html', ashby, 4],
    ['ashby/sierra.html', ashby, 3],
    ['lever/cesiumastro.html', lever, 1],
    // Its only text area asks about visa sponsorship, which is the user's to answer.
    ['lever/simberobotics.html', lever, 0],
    // Role descriptions come from the profile's work entries.
    ['workday/nvidia-my-experience.html', workday, 0],
  ] as Array<[string, Adapter, number]>)('%s', (path, adapter, textareas) => {
    load(path);
    const found = find(adapter);
    expect(found.filter((q) => q.element.tagName === 'TEXTAREA').map((q) => q.label)).toHaveLength(
      textareas,
    );
    expect(found.every((q) => q.label !== '')).toBe(true);
    expect(new Set(found.map((q) => q.id)).size).toBe(found.length);
  });

  it('leaves legal and pay questions, and ones with a saved answer, alone', () => {
    for (const label of ['What are your salary expectations?', 'Describe any criminal history']) {
      document.body.innerHTML = area(label);
      expect(find(greenhouse)).toEqual([]);
    }
    document.body.innerHTML = area('Why do you want to join us?');
    expect(find(greenhouse)).toHaveLength(1);
    const p = emptyProfile();
    p.savedAnswers = { 'Why do you want to join us?': 'Because' };
    expect(find(greenhouse, p)).toEqual([]);
  });

  it('takes one-line boxes only when they ask for prose', () => {
    const box = (label: string) =>
      `<label for="q1">${label}</label><input id="q1" type="text" maxlength="255">`;
    document.body.innerHTML = box('Why this team?');
    expect(find(greenhouse)[0]).toMatchObject({ limits: { characters: 255 } });
    document.body.innerHTML = box('Twitter handle');
    expect(find(greenhouse)).toEqual([]);
  });

  it('finds the cover letter upload, not the resume', () => {
    // Markup from a live Greenhouse form (Airtable), 2026-12-22.
    const upload = (id: string, name: string) =>
      `<div role="group" aria-labelledby="upload-label-${id}" class="file-upload">
        <div id="upload-label-${id}">${name}</div><label for="${id}">Attach</label>
        <input id="${id}" type="file"></div>`;
    document.body.innerHTML =
      upload('resume', 'Resume/CV') + upload('cover_letter', 'Cover Letter');
    const found = find(greenhouse);
    expect(found).toMatchObject([{ type: 'coverLetter', target: 'file' }]);
    expect(found[0]!.element.id).toBe('cover_letter');
    document.body.innerHTML = upload('resume', 'Resume/CV');
    expect(find(greenhouse)).toEqual([]);
  });

  it('treats Lever’s additional information box as a cover letter', () => {
    // Markup from a live Lever form (Palantir), 2026-12-22.
    document.body.innerHTML = `<form id="application-form"><label for="additional-information">
      <h4>Additional information</h4></label><div class="application-additional"><textarea
      placeholder="Add a cover letter or anything else you want to share." name="comments"
      id="additional-information"></textarea></div></form>`;
    expect(find(lever)).toMatchObject([
      { type: 'coverLetter', target: 'text', label: 'Additional information' },
    ]);
  });
});

describe('inserting', () => {
  it('replaces its own draft but never the user’s text', () => {
    document.body.innerHTML = area('Why us?');
    const q = () => find(greenhouse)[0];
    const box = document.querySelector('textarea')!;
    expect(insertAnswer(q(), 'First')).toBe('ok');
    expect(insertAnswer(q(), 'Second')).toBe('ok');
    expect(box.value).toBe('Second');
    box.value = 'Second, edited by hand';
    expect(insertAnswer(q(), 'Third')).toBe('occupied');
    expect(box.value).toBe('Second, edited by hand');
    expect(insertAnswer(undefined, 'x')).toBe('gone');
  });
});

describe('attaching a cover letter', () => {
  const file = new File(['x'], 'Ada_Cover_Letter.pdf');
  const setup = (onChange: (input: HTMLInputElement) => void) => {
    // jsdom has no DataTransfer and won't take a plain list as files.
    vi.stubGlobal(
      'DataTransfer',
      class {
        files: File[] = [];
        items = { add: (f: File) => this.files.push(f) };
      },
    );
    document.body.innerHTML = '<div><input id="cover_letter" type="file"></div>';
    const input = document.querySelector('input')!;
    Object.defineProperty(input, 'files', { value: [], writable: true });
    input.addEventListener('change', () => setTimeout(() => onChange(input)));
    return find(greenhouse)[0];
  };

  it('confirms it once the page shows the file', async () => {
    const q = setup((input) => input.parentElement!.replaceChildren('Ada_Cover_Letter.pdf'));
    expect(await attachCoverLetter(q, file, 100)).toBe('ok');
  });

  it('says so when the page drops the file', async () => {
    const q = setup((input) => input.remove());
    expect(await attachCoverLetter(q, file, 100)).toBe('unconfirmed');
  });
});

describe('job description', () => {
  const ld = (o: object) => `<script type="application/ld+json">${JSON.stringify(o)}</script>`;
  const posting = {
    '@type': 'JobPosting',
    title: 'Engineer',
    hiringOrganization: { name: 'Northwind' },
    description: '<p>Build <b>things</b>.</p><ul><li>Go</li><li><p>SQL</p></li></ul>',
  };

  it('maps form addresses to posting addresses', () => {
    const at = (u: string) => postingUrl(new URL(u));
    expect(at('https://jobs.lever.co/co/1/apply?src=x')).toBe('https://jobs.lever.co/co/1');
    expect(at('https://jobs.ashbyhq.com/co/1/application')).toBe('https://jobs.ashbyhq.com/co/1');
    expect(at('https://x.wd5.myworkdayjobs.com/en-US/S/job/NY/Eng_1/apply/applyManually')).toBe(
      'https://x.wd5.myworkdayjobs.com/en-US/S/job/NY/Eng_1',
    );
    expect(at('https://careers-x.icims.com/jobs/12/eng/candidate?in_iframe=1')).toBe(
      'https://careers-x.icims.com/jobs/12/eng/job?in_iframe=1',
    );
    expect(at('https://job-boards.greenhouse.io/x/jobs/1')).toBeNull();
  });

  it('reads posting data, page markup and twice-escaped HTML', () => {
    document.body.innerHTML = ld(posting);
    expect(jobIn(document)).toEqual({
      title: 'Engineer',
      company: 'Northwind',
      description: 'Build things.\n\n- Go\n\n- SQL',
    });
    document.body.innerHTML = '<h1>Dev</h1><div class="job__description"><p>Hi</p></div>';
    expect(jobIn(document)).toMatchObject({ title: 'Dev', description: 'Hi' });
    expect(htmlToText('&lt;p&gt;Hi &amp;amp; bye&lt;/p&gt;')).toBe('Hi & bye');
  });

  it('prefers the posting page, sends no cookies, and survives a failed fetch', async () => {
    document.body.innerHTML = ld({ ...posting, title: 'Stale' });
    const fetch = vi.fn(async () => new Response(ld(posting)));
    vi.stubGlobal('fetch', fetch);
    const url = new URL('https://jobs.lever.co/co/1/apply');
    expect((await findJob(document, url)).title).toBe('Engineer');
    expect(fetch).toHaveBeenCalledWith(
      'https://jobs.lever.co/co/1',
      expect.objectContaining({ credentials: 'omit' }),
    );
    vi.stubGlobal('fetch', async () => Promise.reject(new Error('offline')));
    expect((await findJob(document, url)).title).toBe('Stale');
  });
});
