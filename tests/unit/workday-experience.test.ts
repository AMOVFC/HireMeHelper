import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { workday } from '@/adapters/workday';
import { emptyProfile, type Profile } from '@/core/profile';

/*
 * A real Workday page: NVIDIA's "My Experience" step, saved by the user (every value
 * blanked). Workday's scripts aren't in the file, so its widgets get the behavior seen live:
 * - Degree buttons open a list without aria-controls, while Field of Study's picked chips
 *   sit in another role=listbox on the page (the Degree bug found on this page).
 * - Date spinbuttons here ignore a pasted value and take typed digits only, updating the
 *   hidden "current value is …" note: the hardest case the date code has to handle.
 */

const html = readFileSync(
  resolve(process.cwd(), 'tests/fixtures/workday/nvidia-my-experience.html'),
  'utf-8',
);

function wireDegrees(options: string[]) {
  for (const button of document.querySelectorAll<HTMLButtonElement>('button[id$="--degree"]')) {
    button.addEventListener('click', () => {
      setTimeout(() => {
        const ul = document.createElement('ul');
        ul.setAttribute('role', 'listbox');
        for (const o of options) {
          const li = document.createElement('li');
          li.setAttribute('role', 'option');
          li.textContent = o;
          li.addEventListener('click', () => {
            button.textContent = o;
            ul.remove();
          });
          ul.append(li);
        }
        document.body.append(ul);
      }, 10);
    });
  }
}

function wireDates() {
  for (const input of document.querySelectorAll<HTMLInputElement>(
    'input[data-automation-id$="-input"][role="spinbutton"]',
  )) {
    const wrapper = input.closest('[data-automation-id^="formField-"]')!;
    const note = wrapper.querySelector('[id^="helpText-"]')!;
    const parts = () =>
      [...wrapper.querySelectorAll<HTMLInputElement>('input[role="spinbutton"]')].map(
        (i) => i.value || (/Month/.test(i.getAttribute('data-automation-id')!) ? 'MM' : 'YYYY'),
      );
    // A pasted value doesn't take…
    input.addEventListener('input', () => {
      if (!input.dataset.typing) input.value = '';
    });
    // …typed digits do.
    input.addEventListener('keydown', (e) => {
      if (e.keyCode < 48 || e.keyCode > 57) return;
      input.dataset.typing = '1';
      input.value += String(e.keyCode - 48);
      delete input.dataset.typing;
      note.textContent = `current value is ${parts().join('/')}`;
    });
  }
}

function profile(): Profile {
  const p = emptyProfile();
  p.contact = { ...p.contact, firstName: 'Ada', lastName: 'Lovelace' };
  p.work = [
    { company: 'Analytical Engines', title: 'Intern', start: '2024-05', end: '2024-11' },
    { company: 'Difference Co', title: 'Developer', start: 'Jan 2025', end: '' },
    { company: 'Self-employed', title: 'Web Developer', start: '06/2023', end: 'Present' },
  ];
  p.education = [
    {
      school: 'State University',
      degree: "Bachelor's Degree",
      major: 'Computer Science',
      start: '2021',
      gradYear: '2025',
    },
    {
      school: 'City College',
      degree: "Bachelor's Degree",
      major: 'Mathematics',
      start: '2021',
      gradYear: '2023',
    },
    {
      school: 'Central High School',
      degree: 'High School Diploma',
      major: '',
      start: '2017',
      gradYear: '2021',
    },
  ];
  return p;
}

const v = (id: string) => (document.getElementById(id) as HTMLInputElement | null)?.value;
const date = (fkit: string) =>
  [
    ...document.querySelectorAll<HTMLInputElement>(
      `[data-fkit-id="${fkit}"] input[role="spinbutton"]`,
    ),
  ].map((i) => i.value);

describe('workday on a real NVIDIA "My Experience" page', () => {
  beforeEach(() => {
    document.documentElement.innerHTML = html;
    wireDegrees(['High School Diploma', 'Associates', 'Bachelors', 'Masters', 'PhD']);
    wireDates();
  });

  it('picks degrees from the list that opens, not from picked chips', async () => {
    await workday.fill(document, profile(), { comboboxTimeoutMs: 300 });
    const degree = (id: string) => document.getElementById(id)!.textContent;
    expect(degree('education-29--degree')).toBe('Bachelors');
    expect(degree('education-30--degree')).toBe('Bachelors');
    expect(degree('education-31--degree')).toBe('High School Diploma');
  });

  it('fills work dates even when Workday only takes typed digits', async () => {
    await workday.fill(document, profile(), { comboboxTimeoutMs: 300 });
    expect(date('workExperience-21--startDate')).toEqual(['5', '2024']);
    expect(date('workExperience-21--endDate')).toEqual(['11', '2024']);
    expect(date('workExperience-22--startDate')).toEqual(['1', '2025']);
  });

  it('fills education start and end years', async () => {
    await workday.fill(document, profile(), { comboboxTimeoutMs: 300 });
    expect(date('education-29--firstYearAttended')).toEqual(['2021']);
    expect(date('education-29--lastYearAttended')).toEqual(['2025']);
    expect(v('education-29--schoolName')).toBe('State University');
  });

  it('says when a work date has a year but the form wants month and year', async () => {
    const p = profile();
    p.work[0]!.start = '2024';
    const result = await workday.fill(document, p, { comboboxTimeoutMs: 300 });
    expect(result.noAnswer).toContain('From (work 1: needs month and year, like 2024-06)');
  });

  it('says which entry is missing a value', async () => {
    const p = profile();
    delete p.education[0]!.start;
    const result = await workday.fill(document, p, { comboboxTimeoutMs: 300 });
    expect(result.noAnswer).toContain('From (education 1)');
  });
});
