import { beforeEach, describe, expect, it } from 'vitest';
import { workday } from '@/adapters/workday';
import { parseDate } from '@/adapters/workday/widgets';
import { emptyProfile, type Profile } from '@/core/profile';

/*
 * A stand-in for Workday's apply flow, built from the structure and quirks that
 * open-source Workday fillers documented on live tenants (Oct–Nov 2026):
 * - fields sit in [data-automation-id=formField-*] wrappers with data-fkit-id
 * - dropdowns are button[aria-haspopup=listbox]; options render a moment after a click
 * - prompts answer Enter only when keyCode is 13; results can be nested categories
 * - setting a date's year re-renders the section and wipes the month
 * - work entries appear only after clicking Add
 * Replace with a real saved page once one is available.
 */

const later = (fn: () => void) => setTimeout(fn, 15);
let counter = 0;

function wrapper(fkit: string, label: string, required = false): HTMLElement {
  const w = document.createElement('div');
  w.setAttribute('data-automation-id', `formField-${fkit.split('--').pop()}`);
  w.setAttribute('data-fkit-id', fkit);
  const l = document.createElement('label');
  l.textContent = label + (required ? '*' : '');
  w.append(l);
  return w;
}

function text(fkit: string, label: string, required = false): HTMLElement {
  const w = wrapper(fkit, label, required);
  const input = document.createElement('input');
  input.type = 'text';
  input.id = fkit;
  w.querySelector('label')!.htmlFor = fkit;
  w.append(input);
  return w;
}

function dropdown(fkit: string, label: string, options: string[], required = false): HTMLElement {
  const w = wrapper(fkit, label, required);
  const button = document.createElement('button');
  const listId = `list-${++counter}`;
  button.setAttribute('aria-haspopup', 'listbox');
  button.setAttribute('aria-controls', listId);
  button.textContent = 'Select One';
  button.addEventListener('click', () => {
    const open = document.getElementById(listId);
    if (open) return open.remove();
    later(() => {
      const ul = document.createElement('ul');
      ul.id = listId;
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
    });
  });
  w.append(button);
  return w;
}

/** A prompt whose items may sit under categories: { 'Job Board': ['LinkedIn Jobs', ...] }. */
function prompt(fkit: string, label: string, tree: Record<string, string[]>, required = false) {
  const w = wrapper(fkit, label, required);
  const box = document.createElement('div');
  box.setAttribute('data-automation-id', 'multiSelectContainer');
  const input = document.createElement('input');
  input.setAttribute('data-uxi-widget-type', 'selectinput');
  box.append(input);
  w.append(box);
  const list = document.createElement('div');
  document.body.append(list);
  const show = (items: string[]) => {
    list.innerHTML = '';
    for (const item of items) {
      const o = document.createElement('div');
      o.setAttribute('data-automation-id', 'promptOption');
      o.textContent = item;
      o.addEventListener('click', () => {
        const children = tree[item];
        if (children && children.length) return later(() => show(children));
        const chip = document.createElement('div');
        chip.setAttribute('data-automation-id', 'selectedItem');
        chip.textContent = item;
        box.append(chip);
        list.innerHTML = '';
      });
      list.append(o);
    }
  };
  input.addEventListener('keydown', (e) => {
    if (e.keyCode !== 13) return; // Workday ignores Enter without keyCode
    const q = input.value.toLowerCase();
    const leaves = Object.entries(tree).flatMap(([cat, kids]) => (kids.length ? kids : [cat]));
    const hits = q ? leaves.filter((l) => l.toLowerCase().includes(q)) : Object.keys(tree);
    later(() => show(hits));
  });
  return w;
}

function radios(fkit: string, legend: string, required = false): HTMLElement {
  const w = document.createElement('div');
  w.setAttribute('data-automation-id', `formField-${fkit}`);
  w.setAttribute('data-fkit-id', fkit);
  w.innerHTML = `<fieldset><legend>${legend}${required ? '*' : ''}</legend>
    <input type="radio" id="${fkit}-y" value="true"><label for="${fkit}-y">Yes</label>
    <input type="radio" id="${fkit}-n" value="false"><label for="${fkit}-n">No</label></fieldset>`;
  return w;
}

function checkbox(fkit: string, label: string, required = false): HTMLElement {
  const w = wrapper(fkit, label, required);
  const box = document.createElement('input');
  box.type = 'checkbox';
  box.id = fkit;
  w.querySelector('label')!.htmlFor = fkit;
  w.append(box);
  return w;
}

function date(fkit: string, label: string): HTMLElement {
  const w = wrapper(fkit, label);
  const render = (year = '') => {
    w.querySelectorAll('input').forEach((i) => i.remove());
    const month = document.createElement('input');
    month.setAttribute('data-automation-id', `${fkit}-dateSectionMonth-input`);
    const y = document.createElement('input');
    y.setAttribute('data-automation-id', `${fkit}-dateSectionYear-input`);
    y.value = year;
    // Setting the year re-renders the section, wiping the month (as on live Workday).
    y.addEventListener('change', () => render(y.value));
    w.append(month, y);
  };
  render();
  return w;
}

function myInformationPage(): void {
  document.body.innerHTML = '<div data-automation-id="applyFlowMyInfoPage"></div>';
  const page = document.body.firstElementChild!;
  page.append(
    prompt(
      'source--source',
      'How Did You Hear About Us?',
      { 'Job Board': ['LinkedIn Jobs', 'Indeed'], 'Company Website': [] },
      true,
    ),
    radios(
      'previousWorker--candidateIsPreviousWorker',
      'Have you previously worked for Acme?',
      true,
    ),
    dropdown('country--country', 'Country', ['Canada', 'United States of America'], true),
    text('name--legalName--firstName', 'Given Name(s)', true),
    text('name--legalName--lastName', 'Family Name', true),
    checkbox('name--preferredCheck', 'I have a preferred name'),
    text('address--addressLine1', 'Address Line 1', true),
    text('address--city', 'City', true),
    dropdown('address--countryRegion', 'State', ['New Jersey', 'New York'], true),
    text('address--postalCode', 'Postal Code', true),
    dropdown('phoneNumber--phoneType', 'Phone Device Type', ['Home', 'Home Cellular'], true),
    text('phoneNumber--phoneNumber', 'Phone Number', true),
    checkbox('phone-sms-opt-in', 'Opt in to text messages'),
    checkbox('termsAndConditions--acceptTermsAndAgreements', 'I agree to the terms', true),
  );
}

function myExperiencePage(): void {
  document.body.innerHTML = `<div data-automation-id="applyFlowMyExpPage">
    <div role="group" aria-labelledby="Work-Experience-section">
      <h3 id="Work-Experience-section">Work Experience</h3>
      <button data-automation-id="add-button">Add</button>
    </div>
    <div role="group" aria-labelledby="Resume/CV-section">
      <div data-automation-id="formField-resumeAttachments" data-fkit-id="resumeAttachments--attachments">
        <label>Resume/CV*</label>
        <input type="file" data-automation-id="file-upload-input-ref">
      </div>
    </div>
  </div>`;
  const section = document.querySelector<HTMLElement>(
    '[aria-labelledby="Work-Experience-section"]',
  )!;
  let k = 11; // Workday numbers entries with a page-wide counter, not 0, 1, 2
  section.querySelector('button')!.addEventListener('click', () =>
    later(() => {
      k++;
      const panel = document.createElement('div');
      panel.setAttribute('role', 'group');
      panel.setAttribute('aria-labelledby', `Work-Experience-${k}-panel`);
      panel.append(
        text(`workExperience-${k}--jobTitle`, 'Job Title', true),
        text(`workExperience-${k}--companyName`, 'Company', true),
        checkbox(`workExperience-${k}--currentlyWorkHere`, 'I currently work here'),
        date(`workExperience-${k}--startDate`, 'From'),
        date(`workExperience-${k}--endDate`, 'To'),
      );
      section.insertBefore(panel, section.querySelector('button'));
    }),
  );
}

function profile(): Profile {
  const p = emptyProfile();
  p.contact = {
    ...p.contact,
    firstName: 'Ada',
    lastName: 'Lovelace',
    phone: '+1 (212) 555-0100',
    addressLine1: '1 Main St',
    city: 'New York',
    state: 'New York',
    postalCode: '10001',
    country: 'United States',
  };
  p.misc = { howDidYouHear: 'LinkedIn', previouslyWorkedHere: false };
  p.work = [
    { company: 'Vodafone', title: 'Intern', start: '2025-06', end: '2025-08' },
    { company: 'NYU', title: 'Research Assistant', start: '09/2025', end: 'Present' },
  ];
  return p;
}

const val = (id: string) => (document.getElementById(id) as HTMLInputElement).value;
const button = (fkit: string) =>
  document.querySelector(`[data-fkit-id="${fkit}"] button`)?.textContent;

describe('workday adapter', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
  });

  it('detects Workday hosts', () => {
    const d = (u: string) => workday.detect(new URL(u), document);
    expect(d('https://nvidia.wd5.myworkdayjobs.com/en-US/External/job/x')).toBe(true);
    expect(d('https://wd1.myworkdaysite.com/recruiting/acme/careers')).toBe(true);
    expect(d('https://myworkdayjobs.com.evil.example/')).toBe(false);
  });

  it('fills My Information, leaving consents and opt-ins to the user', async () => {
    myInformationPage();
    const result = await workday.fill(document, profile(), { comboboxTimeoutMs: 300 });

    expect(val('name--legalName--firstName')).toBe('Ada');
    expect(val('address--postalCode')).toBe('10001');
    // The country code has its own field, so the number goes in without it.
    expect(val('phoneNumber--phoneNumber')).toBe('2125550100');
    expect(button('country--country')).toBe('United States of America');
    expect(button('address--countryRegion')).toBe('New York');
    // "Mobile" isn't listed; the built-in synonym "Home Cellular" is.
    expect(button('phoneNumber--phoneType')).toBe('Home Cellular');
    // Nested source: the search finds the leaf under "Job Board".
    expect(
      document.querySelector('[data-fkit-id="source--source"] [data-automation-id="selectedItem"]')
        ?.textContent,
    ).toBe('LinkedIn Jobs');
    expect(
      (document.getElementById('previousWorker--candidateIsPreviousWorker-n') as HTMLInputElement)
        .checked,
    ).toBe(true);

    expect((document.getElementById('phone-sms-opt-in') as HTMLInputElement).checked).toBe(false);
    expect((document.getElementById('name--preferredCheck') as HTMLInputElement).checked).toBe(
      false,
    );
    const terms = document.getElementById(
      'termsAndConditions--acceptTermsAndAgreements',
    ) as HTMLInputElement;
    expect(terms.checked).toBe(false);
    expect(result.unfilled.map((f) => f.label)).toEqual(['I agree to the terms']);
  });

  it('never overwrites an answer already on the page', async () => {
    myInformationPage();
    (document.getElementById('name--legalName--firstName') as HTMLInputElement).value = 'Augusta';
    await workday.fill(document, profile(), { comboboxTimeoutMs: 300 });
    expect(val('name--legalName--firstName')).toBe('Augusta');
  });

  it('adds work entries and fills each, dates year first', async () => {
    myExperiencePage();
    const result = await workday.fill(document, profile(), { comboboxTimeoutMs: 300 });

    const titles = [...document.querySelectorAll<HTMLInputElement>('input[id$="--jobTitle"]')];
    expect(titles.map((t) => t.value)).toEqual(['Intern', 'Research Assistant']);
    const year = (id: string) =>
      document.querySelector<HTMLInputElement>(
        `[data-automation-id="${id}-dateSectionYear-input"]`,
      )!.value;
    const month = (id: string) =>
      document.querySelector<HTMLInputElement>(
        `[data-automation-id="${id}-dateSectionMonth-input"]`,
      )!.value;
    expect([year('workExperience-12--startDate'), month('workExperience-12--startDate')]).toEqual([
      '2025',
      '6',
    ]);
    expect([year('workExperience-12--endDate'), month('workExperience-12--endDate')]).toEqual([
      '2025',
      '8',
    ]);
    // Current job: "I currently work here" ticked, no end date.
    expect(
      (document.getElementById('workExperience-13--currentlyWorkHere') as HTMLInputElement).checked,
    ).toBe(true);
    expect(year('workExperience-13--endDate')).toBe('');
    expect(result.unfilled).toEqual([]);
  });

  it('names the step on screen', () => {
    myExperiencePage();
    expect(workday.describePage?.(document)).toBe('My Experience');
  });
});

describe('parseDate', () => {
  it.each([
    ['2025-06', { year: 2025, month: 6 }],
    ['06/2025', { year: 2025, month: 6 }],
    ['June 2025', { year: 2025, month: 6 }],
    ['Sept. 2024', { year: 2024, month: 9 }],
    ['2027', { year: 2027 }],
    ['Present', null],
  ])('%s', (input, expected) => {
    expect(parseDate(input)).toEqual(expected);
  });
});
