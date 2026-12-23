import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { greenhouse } from '@/adapters/greenhouse';
import { emptyProfile, type Profile } from '@/core/profile';

const fixture = readFileSync(
  resolve(process.cwd(), 'tests/fixtures/greenhouse/pdt-job-board.html'),
  'utf-8',
);

function profile(): Profile {
  const p = emptyProfile();
  p.contact = {
    ...p.contact,
    firstName: 'Ada',
    lastName: 'Lovelace',
    email: 'ada@example.com',
    phone: '555-0100',
    city: 'New York',
    country: 'United States',
    linkedin: 'https://linkedin.com/in/ada',
    website: 'https://ada.dev',
  };
  p.authorization = { authorizedToWork: true, needsSponsorship: false };
  p.savedAnswers = { 'How did you hear about this job?': 'Company website' };
  return p;
}

const byId = (id: string) => document.getElementById(id) as HTMLInputElement;

beforeEach(() => {
  document.documentElement.innerHTML = fixture;
});

describe('greenhouse adapter on the PDT fixture', () => {
  it('detects Greenhouse hosts only', () => {
    expect(greenhouse.detect(new URL('https://job-boards.greenhouse.io/x/jobs/1'), document)).toBe(
      true,
    );
    expect(greenhouse.detect(new URL('https://boards.greenhouse.io/embed/job_app'), document)).toBe(
      true,
    );
    expect(greenhouse.detect(new URL('https://notgreenhouse.io/'), document)).toBe(false);
  });

  it('maps fixed and custom fields to profile keys', () => {
    const keys = Object.fromEntries(
      greenhouse.scanFields(document).map((f) => [f.element.id, [f.kind, f.key]]),
    );
    expect(keys).toMatchObject({
      first_name: ['text', 'contact.firstName'],
      email: ['text', 'contact.email'],
      country: ['combobox', 'contact.country'],
      'candidate-location': ['combobox', 'contact.city'],
      resume: ['file', null],
      'school--0': ['combobox', 'education.school'],
      question_69938700: ['text', 'contact.linkedin'],
      question_69938701: ['text', 'contact.website'],
      question_69938691: ['combobox', 'authorization.authorizedToWork'],
      question_69938692: ['combobox', 'authorization.needsSponsorship'],
      question_69938693: ['text', 'misc.howDidYouHear'],
      question_69938694: ['textarea', null],
      gender: ['combobox', 'eeo.gender'],
      hispanic_ethnicity: ['combobox', 'eeo.hispanic'],
      veteran_status: ['combobox', 'eeo.veteran'],
    });
  });

  it('fills text fields and saved answers, and reports required gaps', async () => {
    const result = await greenhouse.fill(document, profile(), { comboboxTimeoutMs: 0 });

    expect(byId('first_name').value).toBe('Ada');
    expect(byId('last_name').value).toBe('Lovelace');
    expect(byId('email').value).toBe('ada@example.com');
    expect(byId('phone').value).toBe('555-0100');
    expect(byId('question_69938700').value).toBe('https://linkedin.com/in/ada');
    expect(byId('question_69938693').value).toBe('Company website');

    // Without react-select running, dropdowns can't open, so required ones are reported,
    // along with the two essay questions that have no saved answer.
    const unfilled = result.unfilled.map((f) => f.element.id).sort();
    expect(unfilled).toEqual(
      [
        'candidate-location',
        'country',
        'question_69938691',
        'question_69938692',
        'question_69938694',
        'question_69938695',
      ].sort(),
    );
  });

  it('skips controls that are not questions (phone country search, reCAPTCHA)', () => {
    document.body.insertAdjacentHTML(
      'beforeend',
      '<input id="iti-0__search-input" type="text"><textarea id="g-recaptcha-response-1"></textarea>',
    );
    const ids = greenhouse.scanFields(document).map((f) => f.element.id);
    expect(ids).not.toContain('iti-0__search-input');
    expect(ids).not.toContain('g-recaptcha-response-1');
  });

  it('never overwrites what the user already typed', async () => {
    byId('first_name').value = 'Augusta';
    await greenhouse.fill(document, profile(), { comboboxTimeoutMs: 0 });
    expect(byId('first_name').value).toBe('Augusta');
  });
});

describe('a page that rebuilds its form while it is being filled', () => {
  const rebuild = () => {
    document.documentElement.innerHTML = fixture;
  };

  it('fills the wiped fields again', async () => {
    setTimeout(rebuild, 20);
    const result = await greenhouse.fill(document, profile(), {
      comboboxTimeoutMs: 10,
      settleMs: 40,
    });
    expect(byId('first_name').value).toBe('Ada');
    expect(result.unfilled.every((f) => f.element.isConnected)).toBe(true);
  });

  it('does not count answers the page keeps throwing away', async () => {
    const timer = setInterval(rebuild, 5);
    const kept = await greenhouse
      .fill(document, profile(), { comboboxTimeoutMs: 10, settleMs: 40 })
      .finally(() => clearInterval(timer));
    rebuild();
    const steady = await greenhouse.fill(document, profile(), {
      comboboxTimeoutMs: 10,
      settleMs: 40,
    });
    expect(kept.filled).toBeLessThan(steady.filled);
    expect(kept.unfilled.map((f) => f.label)).toContain('First Name');
  });
});
