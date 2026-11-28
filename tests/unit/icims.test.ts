import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { icims } from '@/adapters/icims';
import { emptyProfile, type Profile } from '@/core/profile';

const load = (name: string) => {
  document.documentElement.innerHTML = readFileSync(
    resolve(process.cwd(), `tests/fixtures/icims/${name}.html`),
    'utf-8',
  );
};

/** iCIMS's searchable dropdown, as documented: click → search box → li results. */
function wireDropdown(selectId: string) {
  const select = document.getElementById(selectId) as HTMLSelectElement;
  const opener = document.getElementById(`${selectId}_icimsDropdown`)!;
  const shown = document.getElementById(`${selectId}_fakeSelected_icimsDropdown`)!;
  opener.addEventListener('click', (e) => {
    e.preventDefault();
    const box = document.createElement('input');
    box.setAttribute('aria-controls', `${selectId}_dropdown-results`);
    const list = document.createElement('ul');
    list.id = `${selectId}_dropdown-results`;
    box.addEventListener('input', () => {
      list.innerHTML = '';
      [...select.options].forEach((o, i) => {
        if (!o.value || !o.text.toLowerCase().includes(box.value.toLowerCase())) return;
        const li = document.createElement('li');
        li.id = `result-selectable_${selectId}_${i}`;
        li.textContent = o.text;
        li.addEventListener('click', () => {
          select.selectedIndex = i;
          shown.textContent = o.text;
          box.remove();
          list.remove();
        });
        list.append(li);
      });
    });
    document.body.append(box, list);
  });
  return { select, shown };
}

function profile(): Profile {
  const p = emptyProfile();
  p.contact = {
    ...p.contact,
    firstName: 'Ada',
    lastName: 'Lovelace',
    email: 'ada@example.com',
    phone: '2125550100',
    addressLine1: '1 Main St',
    city: 'New York',
    state: 'New York',
    postalCode: '10001',
  };
  p.authorization = { authorizedToWork: true, needsSponsorship: false };
  return p;
}

const val = (id: string) => (document.getElementById(id) as HTMLInputElement).value;
const isChecked = (id: string) => (document.getElementById(id) as HTMLInputElement).checked;

describe('icims adapter', () => {
  it('detects iCIMS portals', () => {
    const d = (u: string) => icims.detect(new URL(u), document);
    expect(d('https://careers-acme.icims.com/jobs/1/x/job?in_iframe=1')).toBe(true);
    expect(d('https://icims.com.evil.example/')).toBe(false);
  });

  it('email step (live capture): fills the email, leaves consent and captcha to the user', async () => {
    load('email-step');
    expect(icims.describePage?.(document)).toBe('Email');
    const ids = icims.scanFields(document).map((f) => f.element.id);
    expect(ids).toContain('email');
    expect(ids.some((id) => /captcha/i.test(id))).toBe(false);

    await icims.fill(document, profile(), { comboboxTimeoutMs: 100 });
    expect(val('email')).toBe('ada@example.com');
    expect(isChecked('accept_gdpr')).toBe(false);
  });

  it('candidate profile: fills contact and questions, picks the state through the widget', async () => {
    load('candidate-profile.synthetic');
    const state = wireDropdown('PersonProfileFields.AddressState');
    const result = await icims.fill(document, profile(), { comboboxTimeoutMs: 300 });

    expect(val('PersonProfileFields.Login')).toBe('ada@example.com');
    expect(val('PersonProfileFields.FirstName')).toBe('Ada');
    expect(val('PersonProfileFields.AddressStreet1')).toBe('1 Main St');
    expect(val('PersonProfileFields.AddressZip')).toBe('10001');
    expect(val('PersonProfileFields.PhoneNumber')).toBe('2125550100');
    expect(state.select.value).toBe('NY');
    expect(state.shown.textContent).toBe('New York');
    expect(isChecked('rcf3048_1')).toBe(true);
    expect(isChecked('rcf3049_2')).toBe(true);
    expect((document.getElementById('PersonProfileFields.Gender') as HTMLSelectElement).value).toBe(
      'I do not wish to self-identify',
    );

    // Passwords, the privacy box and the SMS opt-in are the user's.
    expect(val('PersonProfileFields.Password')).toBe('');
    expect(isChecked('accept_privacy')).toBe(false);
    expect(isChecked('PersonProfileFields.SMS')).toBe(false);
    expect(result.unfilled.map((f) => f.label).sort()).toEqual(
      ['Confirm Password', 'Password', 'Privacy acknowledgement'].sort(),
    );
    // The job-search box on the same page is not part of the application.
    expect(val('kw')).toBe('');
  });

  it('sets the posted value even without the dropdown widget', async () => {
    load('candidate-profile.synthetic');
    document.getElementById('PersonProfileFields.AddressState_icimsDropdown')!.remove();
    await icims.fill(document, profile(), { comboboxTimeoutMs: 50 });
    expect(
      (document.getElementById('PersonProfileFields.AddressState') as HTMLSelectElement).value,
    ).toBe('NY');
  });

  it('knows whether the resume is already on the page', () => {
    load('candidate-profile.synthetic');
    expect(icims.hasResume?.(document)).toBe(false);
    const row = document.getElementById('PortalProfileFields.Resume_File')!.parentElement!;
    row.insertAdjacentHTML(
      'beforeend',
      '<span>Resume202611070210.pdf</span> <a>Replace Resume</a>',
    );
    expect(icims.hasResume?.(document)).toBe(true);
  });
});
