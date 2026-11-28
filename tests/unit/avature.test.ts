import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { avature } from '@/adapters/avature';
import { emptyProfile, type Profile } from '@/core/profile';

/*
 * A real Avature page: Intuit's "Register" form, saved by the user before filling.
 * Avature's scripts aren't in the file, so two behaviors are added the way the page does
 * them: choosing a degree reveals the University field, and University is a select2 search
 * box whose options come from the server.
 */

const html = readFileSync(
  resolve(process.cwd(), 'tests/fixtures/avature/intuit-register.html'),
  'utf-8',
);

function wireDegreeReveal() {
  document.getElementById('5042-2-0')!.addEventListener('change', () => {
    document.getElementById('fieldSpecContainer5042-9-0')!.removeAttribute('hidden');
  });
}

function wireSchoolSearch(schools: string[]) {
  const select = document.getElementById('5042-9-0') as HTMLSelectElement;
  const opener = select.parentElement!.querySelector('.select2-selection')!;
  opener.addEventListener('mousedown', () => {
    const drop = document.createElement('span');
    drop.className = 'select2-container select2-container--open';
    drop.innerHTML =
      '<input class="select2-search__field"><ul class="select2-results__options"></ul>';
    document.body.append(drop);
    const search = drop.querySelector('input')!;
    const list = drop.querySelector('ul')!;
    search.addEventListener('keyup', () =>
      setTimeout(() => {
        list.innerHTML = '';
        for (const s of schools.filter((x) =>
          x.toLowerCase().includes(search.value.toLowerCase()),
        )) {
          const li = document.createElement('li');
          li.className = 'select2-results__option';
          li.setAttribute('role', 'option');
          li.textContent = s;
          li.addEventListener('mouseup', () => {
            select.append(new Option(s, '99', true, true));
            drop.remove();
          });
          list.append(li);
        }
      }, 20),
    );
  });
}

function profile(): Profile {
  const p = emptyProfile();
  p.contact = {
    ...p.contact,
    firstName: 'Ada',
    lastName: 'Lovelace',
    email: 'ada@example.com',
    phone: '2125550100',
    linkedin: 'https://linkedin.com/in/ada',
    city: 'New York',
    state: 'New York',
    postalCode: '10001',
    country: 'United States',
  };
  p.education = [
    {
      school: 'New York University',
      degree: "Bachelor's Degree",
      major: 'Computer Science',
      start: '2023',
      gradYear: '2027-05',
    },
  ];
  p.work = [{ company: 'Analytical Engines', title: 'Intern', start: '2025-06', end: '' }];
  return p;
}

const val = (id: string) => (document.getElementById(id) as HTMLInputElement).value;
const shown = (id: string) => {
  const s = document.getElementById(id) as HTMLSelectElement;
  return s.selectedOptions[0]?.textContent?.trim();
};

describe('avature on Intuit’s real Register page', () => {
  beforeEach(() => {
    document.documentElement.innerHTML = html;
    wireDegreeReveal();
    wireSchoolSearch([
      'New York University',
      'NYU Tandon School of Engineering',
      'Stony Brook University',
    ]);
  });

  it('detects Avature hosts', () => {
    expect(
      avature.detect(
        new URL('https://intuit.avature.net/en_US/externalCareers/Register'),
        document,
      ),
    ).toBe(true);
    expect(avature.detect(new URL('https://avature.net.evil.example/'), document)).toBe(false);
  });

  it('fills contact, home address, education and work', async () => {
    const result = await avature.fill(document, profile(), { comboboxTimeoutMs: 500 });

    expect(val('5032')).toBe('Ada');
    expect(val('5033')).toBe('Lovelace');
    expect(val('5034')).toBe('ada@example.com');
    expect(val('5035')).toBe('2125550100');
    expect(val('5037')).toBe('https://linkedin.com/in/ada');
    expect(shown('5038')).toBe('United States');
    expect(val('5040')).toBe('New York');
    expect(val('5041')).toBe('10001');

    expect(shown('5042-2-0')).toBe("Bachelor's Degree");
    expect(shown('5042-9-0')).toBe('New York University'); // revealed, then searched
    expect(shown('5042-5-0')).toBe('No'); // graduating in 2027

    expect(val('5043-1-0')).toBe('Analytical Engines');
    expect(val('5043-2-0')).toBe('Intern');
    expect(shown('5043-6-0')).toBe('Yes'); // no end date: current
    expect(val('5043-4-0')).toBe('2025-06');
    expect(val('5043-5-0')).toBe('');

    // Passwords and the privacy agreement are the user's; they're outlined as required.
    expect(val('5045')).toBe('');
    expect((document.getElementById('5051') as HTMLInputElement).checked).toBe(false);
    expect(result.unfilled.map((f) => f.label)).toEqual(
      expect.arrayContaining(['Password', 'Password confirmation']),
    );
  });

  it('never answers the talent-community or text-message opt-ins', async () => {
    await avature.fill(document, profile(), { comboboxTimeoutMs: 200 });
    expect(
      document.querySelectorAll('input[name="5048"]:checked, input[name="5050"]:checked'),
    ).toHaveLength(0);
  });

  it('names the profile gaps on this form', async () => {
    const p = profile();
    p.contact.postalCode = '';
    p.work[0]!.start = '';
    const result = await avature.fill(document, p, { comboboxTimeoutMs: 200 });
    expect(result.noAnswer).toEqual(
      expect.arrayContaining(['Home zip code/postal code', 'Start date (work 1)']),
    );
  });
});
