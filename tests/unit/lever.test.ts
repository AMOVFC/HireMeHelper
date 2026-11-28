import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { lever } from '@/adapters/lever';
import { emptyProfile, type Profile } from '@/core/profile';

const load = (name: string) => {
  document.documentElement.innerHTML = readFileSync(
    resolve(process.cwd(), `tests/fixtures/lever/${name}.html`),
    'utf-8',
  );
};

function profile(): Profile {
  const p = emptyProfile();
  p.contact = {
    ...p.contact,
    firstName: 'Ada',
    lastName: 'Lovelace',
    email: 'ada@example.com',
    phone: '2125550100',
    city: 'New York',
    state: 'NY',
    linkedin: 'https://linkedin.com/in/ada',
    github: 'https://github.com/ada',
    website: 'https://ada.dev',
  };
  p.work = [{ company: 'Vodafone', title: 'Intern', start: '2025-06', end: '' }];
  return p;
}

const field = (name: string) => document.querySelector<HTMLInputElement>(`[name="${name}"]`)!;
const checkedIn = (name: string) =>
  [...document.querySelectorAll<HTMLInputElement>(`input[name="${name}"]:checked`)].map(
    (i) => i.value,
  );

describe('lever adapter', () => {
  it('detects only jobs.lever.co', () => {
    expect(lever.detect(new URL('https://jobs.lever.co/acme/1/apply'), document)).toBe(true);
    expect(lever.detect(new URL('https://lever.co.evil.example/'), document)).toBe(false);
  });

  it('maps fixed and custom fields on CesiumAstro', () => {
    load('cesiumastro');
    const fields = lever.scanFields(document) as Array<
      ReturnType<typeof lever.scanFields>[number] & { name: string }
    >;
    const byName = Object.fromEntries(fields.map((f) => [f.name, f]));
    expect(byName['name']?.label).toBe('Full name');
    expect(byName['org']?.key).toBe('work.currentCompany');
    expect(byName['urls[LinkedIn]']?.key).toBe('contact.linkedin');
    expect(byName['eeo[race]']?.kind).toBe('radio');
    expect(byName['resume']?.kind).toBe('file');
  });

  it('fills CesiumAstro: contact, links, current company, EEO declines and signature', async () => {
    load('cesiumastro');
    const result = await lever.fill(document, profile(), { comboboxTimeoutMs: 0 });
    expect(field('name').value).toBe('Ada Lovelace');
    expect(field('email').value).toBe('ada@example.com');
    expect(field('phone').value).toBe('2125550100');
    expect(field('location').value).toBe('New York');
    expect(field('org').value).toBe('Vodafone');
    expect(field('urls[LinkedIn]').value).toBe('https://linkedin.com/in/ada');
    expect(field('eeo[gender]').value).toBe('Decline to self-identify');
    expect(checkedIn('eeo[race]')[0]).toMatch(/decline/i);
    expect(field('eeo[veteran]').value).toMatch(/decline|not wish|don.t wish/i);
    expect(field('eeo[disability]').value).toMatch(/do not want to answer/i);
    expect(field('eeo[disabilitySignature]').value).toBe('Ada Lovelace');
    expect(field('eeo[disabilitySignatureDate]').value).toMatch(/^\d{2}\/\d{2}\/\d{4}$/);

    // The certification card is a consent: never ticked, outlined because it's required.
    const consent = result.unfilled.find((f) => /certify/i.test(f.label));
    expect(consent).toBeDefined();
    expect(document.querySelectorAll('input[type="checkbox"]:checked')).toHaveLength(0);
  });

  it('fills SimbeRobotics links and leaves the required essay', async () => {
    load('simberobotics');
    const result = await lever.fill(document, profile(), { comboboxTimeoutMs: 0 });
    expect(field('urls[LinkedIn]').value).toBe('https://linkedin.com/in/ada');
    expect(field('urls[GitHub]').value).toBe('https://github.com/ada');
    expect(field('urls[Portfolio]').value).toBe('https://ada.dev');
    expect(field('urls[Twitter]').value).toBe('');
    expect(result.unfilled.some((f) => f.kind === 'textarea')).toBe(true);
  });

  it('never overwrites what Lever already filled from the resume', async () => {
    load('bestegg');
    field('name').value = 'ADA LOVELACE';
    await lever.fill(document, profile(), { comboboxTimeoutMs: 0 });
    expect(field('name').value).toBe('ADA LOVELACE');
  });
});
