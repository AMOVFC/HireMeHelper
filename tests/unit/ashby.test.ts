import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ashby } from '@/adapters/ashby';
import { DECLINE, emptyProfile, type Profile } from '@/core/profile';

const load = (name: string) => {
  document.documentElement.innerHTML = readFileSync(
    resolve(process.cwd(), `tests/fixtures/ashby/${name}.html`),
    'utf-8',
  );
  // The fixtures are static, so give the Yes/No buttons the behavior React adds live.
  for (const b of document.querySelectorAll<HTMLElement>(
    '.ashby-application-form-input-yesno-option',
  )) {
    b.addEventListener('click', () => {
      b.parentElement!.querySelectorAll('button').forEach((x) =>
        x.setAttribute('aria-pressed', 'false'),
      );
      b.setAttribute('aria-pressed', 'true');
    });
  }
};

function profile(): Profile {
  const p = emptyProfile();
  p.contact = {
    ...p.contact,
    firstName: 'Ada',
    lastName: 'Lovelace',
    email: 'ada@example.com',
    phone: '2125550100',
    linkedin: 'https://linkedin.com/in/ada',
    github: 'https://github.com/ada',
  };
  p.education = [
    {
      school: 'New York University',
      degree: "Bachelor's Degree",
      major: 'Computer Science',
      gradYear: '2027-05',
      gpa: '3.8',
    },
  ];
  p.authorization = { authorizedToWork: true, needsSponsorship: false };
  p.logistics = { willingToRelocate: true, onsiteOk: true };
  p.misc.howDidYouHear = 'LinkedIn';
  return p;
}

const byLabel = (label: string) =>
  ashby.scanFields(document).find((f) => f.label.startsWith(label));
const value = (label: string) => (byLabel(label)?.element as HTMLInputElement).value;
const checked = (label: string) =>
  [...(byLabel(label)?.element.querySelectorAll<HTMLInputElement>('input:checked') ?? [])].map(
    (i) => document.querySelector(`label[for="${i.id}"]`)?.textContent,
  );
const pressed = (label: string) =>
  byLabel(label)?.element.querySelector('[aria-pressed="true"]')?.textContent;

describe('ashby adapter', () => {
  it('detects only jobs.ashbyhq.com', () => {
    expect(ashby.detect(new URL('https://jobs.ashbyhq.com/Sierra/x/application'), document)).toBe(
      true,
    );
    expect(ashby.detect(new URL('https://ashbyhq.com.evil.example/'), document)).toBe(false);
  });

  it('maps Sierra’s fields, including system and custom ones', () => {
    load('sierra');
    const keys = Object.fromEntries(
      ashby.scanFields(document).map((f) => [f.label, [f.kind, f.key]]),
    );
    expect(keys).toMatchObject({
      'Legal First Name': ['text', 'contact.firstName'],
      'Legal Last Name': ['text', 'contact.lastName'],
      Email: ['text', 'contact.email'],
      Phone: ['text', 'contact.phone'],
      Resume: ['file', null],
      LinkedIn: ['text', 'contact.linkedin'],
      'GitHub or personal website': ['text', 'contact.github'],
      'What University  do you currently attend?': ['prompt', 'education.school'],
      'What is your GPA?': ['text', 'education.gpa'],
    });
  });

  it('fills Sierra: names, contact, links, GPA; leaves essays and the consent box', async () => {
    load('sierra');
    const result = await ashby.fill(document, profile(), { comboboxTimeoutMs: 0 });
    expect(value('Legal First Name')).toBe('Ada');
    expect(value('Preferred First & Last Name')).toBe('Ada Lovelace');
    expect(value('Email')).toBe('ada@example.com');
    expect(value('LinkedIn')).toBe('https://linkedin.com/in/ada');
    expect(value('GitHub or personal website')).toBe('https://github.com/ada');
    expect(value('What is your GPA?')).toBe('3.8');
    expect(checked('How did you hear')).toEqual(['LinkedIn']);

    const consent = ashby
      .scanFields(document)
      .find((f) => /Trust is one of/.test(f.label) || f.element.textContent?.includes('I confirm'));
    expect(consent?.element.querySelector('input:checked')).toBeNull();

    const gaps = result.unfilled.map((f) => f.label);
    expect(gaps).toContain('Why are you excited to join us at Sierra?');
    expect(gaps).toContain('Name pronounciation');
    expect(gaps).not.toContain('Email');
  });

  it('fills Etched: Yes/No buttons, program type radio, graduation date, school and major', async () => {
    load('etched');
    await ashby.fill(document, profile(), { comboboxTimeoutMs: 0 });
    expect(value('Name')).toBe('Ada Lovelace');
    expect(value('Preferred Name')).toBe('Ada');
    expect(value('College or University')).toBe('New York University');
    expect(value('Major or Field of Study')).toBe('Computer Science');
    expect(checked('Current Program Type')).toEqual(["Bachelor's Degree"]);
    expect(value('Expected Graduation Date')).toBe('05/01/2027');
    expect(pressed('Are you able to work in-person in San Jose')).toBe('Yes');
  });

  it('fills Commure: sponsorship Yes/No, source checkbox, EEO declines', async () => {
    load('commure');
    await ashby.fill(document, profile(), { comboboxTimeoutMs: 0 });
    expect(pressed('Will you now or in the future require sponsorship')).toBe('No');
    expect(checked('How did you hear about Commure?')).toEqual(['LinkedIn']);
    expect(checked('Gender')).toEqual(['Decline to self-identify']);
    expect(checked('Veteran Status')[0]).toMatch(/decline/i);
  });

  it('never invents a graduation month from a year alone', async () => {
    load('etched');
    const p = profile();
    p.education[0]!.gradYear = '2027';
    await ashby.fill(document, p, { comboboxTimeoutMs: 0 });
    expect(value('Expected Graduation Date')).toBe('');
  });

  it('keeps EEO answers at decline by default', () => {
    expect(emptyProfile().eeo.gender).toBe(DECLINE);
  });
});
