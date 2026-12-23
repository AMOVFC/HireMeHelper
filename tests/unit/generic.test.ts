import { beforeEach, describe, expect, it } from 'vitest';
import { generic, setCorrections, type GenericField } from '@/adapters/generic';
import { emptyProfile, type Profile } from '@/core/profile';
import { matchField, splitWords } from '@/matcher/field';

function profile(): Profile {
  const p = emptyProfile();
  p.contact = {
    ...p.contact,
    firstName: 'Ada',
    lastName: 'Lovelace',
    email: 'ada@example.com',
    phone: '212-555-0100',
    city: 'New York',
    state: 'New York',
    country: 'United States',
    linkedin: 'https://linkedin.com/in/ada',
  };
  p.authorization = { authorizedToWork: true, needsSponsorship: false };
  return p;
}

const FORM = `
  <nav><input name="q" aria-label="Email"></nav>
  <form>
    <label for="a1">First name *</label><input id="a1" required>
    <div><span>Last Name</span><div><input name="x2"></div></div>
    <input placeholder="Email address" name="x3">
    <input name="candidate[phoneNumber]" type="tel">
    <label>State <select id="st"><option value="">Select…</option><option value="NJ">New Jersey</option><option value="NY">New York</option></select></label>
    <fieldset><legend>Will you now or in the future require sponsorship?</legend>
      <label><input type="radio" name="sp" value="1" required> Yes</label>
      <label><input type="radio" name="sp" value="0"> No</label></fieldset>
    <fieldset><legend>Emergency contact</legend>
      <label for="e1">Phone</label><input id="e1"></fieldset>
    <label><input type="checkbox" id="terms" required> I agree to the terms</label>
    <label><input type="checkbox" id="news"> Send me job alerts</label>
    <label for="why">Why us?</label><textarea id="why" required></textarea>
    <div><p>Upload your resume</p><input type="file" id="f1"></div>
    <button type="submit">Submit application</button>
  </form>`;

const q = <T extends HTMLElement = HTMLInputElement>(s: string) => document.querySelector<T>(s)!;

beforeEach(() => {
  setCorrections({});
  document.body.innerHTML = FORM;
});

describe('generic adapter', () => {
  it('fills what it recognizes and leaves the rest', async () => {
    let submitted = 0;
    q('form').addEventListener('submit', () => submitted++);
    const result = await generic.fill(document, profile());
    expect(q('#a1').value).toBe('Ada');
    expect(q('[name=x2]').value).toBe('Lovelace');
    expect(q('[name=x3]').value).toBe('ada@example.com');
    expect(q('[type=tel]').value).toBe('212-555-0100');
    expect(q<HTMLSelectElement>('#st').value).toBe('NY');
    expect(q('[name=sp][value="0"]').checked).toBe(true);
    // Not the applicant's phone, not the site's search box, never a consent.
    expect(q('#e1').value).toBe('');
    expect(q('[name=q]').value).toBe('');
    expect(q('#terms').checked).toBe(false);
    expect(q('#news').checked).toBe(false);
    expect(result.unfilled.map((f) => f.label)).toEqual(['I agree to the terms', 'Why us?']);
    expect(submitted).toBe(0);
  });

  it('keeps what the user typed', async () => {
    q('#a1').value = 'Augusta';
    await generic.fill(document, profile());
    expect(q('#a1').value).toBe('Augusta');
  });

  it('applies a correction, replacing its own earlier answer', async () => {
    await generic.fill(document, profile());
    setCorrections({ 'last name': 'legalName.last', 'first name': '' });
    const p = profile();
    p.legalName.last = 'King';
    await generic.fill(document, p);
    expect(q('[name=x2]').value).toBe('King');
    expect(q('#a1').value).toBe('');
    const field = (generic.scanFields(document) as GenericField[]).find(
      (f) => f.element.id === 'a1',
    );
    expect(field).toMatchObject({ key: null, guess: 'contact.firstName' });
  });

  it('reads fields inside open shadow roots', async () => {
    document.body.innerHTML = '<x-a></x-a><x-b label="Email"></x-b><x-c label="City"></x-c>';
    q('x-a').attachShadow({ mode: 'open' }).innerHTML =
      '<label for="i">First name</label><input id="i">';
    q('x-b').attachShadow({ mode: 'open' }).innerHTML = '<input>';
    q('x-c').attachShadow({ mode: 'open' }).innerHTML = '<input>';
    await generic.fill(document, profile());
    const val = (s: string) => q(s).shadowRoot!.querySelector('input')!.value;
    expect([val('x-a'), val('x-b'), val('x-c')]).toEqual(['Ada', 'ada@example.com', 'New York']);
  });

  it('ignores logins and pages whose form has its own adapter', () => {
    document.body.innerHTML =
      '<form><input type="email" aria-label="Email"><input type="password"></form>';
    expect(generic.scanFields(document)).toEqual([]);
    document.body.innerHTML = `${FORM}<iframe src="https://job-boards.greenhouse.io/embed/job_app?for=x"></iframe>`;
    expect(generic.scanFields(document)).toEqual([]);
  });
});

describe('matchField', () => {
  it.each([
    [{ label: 'Your e-mail' }, 'contact.email'],
    [{ label: 'Telehpone' }, 'contact.phone'],
    [{ label: 'State/Province' }, 'contact.state'],
    [{ label: 'ZIP / Postal Code' }, 'contact.postalCode'],
    [{ label: '', name: 'applicant_firstName' }, 'contact.firstName'],
    [{ label: '', autocomplete: 'section-a shipping postal-code' }, 'contact.postalCode'],
    [{ label: 'Confirm email' }, 'contact.email'],
    [{ label: 'Referrer email' }, null],
    [{ label: 'Company phone', autocomplete: 'tel' }, null],
    [{ label: '', name: 'company_name' }, null],
    [{ label: 'Name', section: 'References' }, null],
    [{ label: 'What is the name of your favorite city?', name: 'city' }, null],
    [{ label: 'Start date', name: 'first' }, null],
  ])('%o', (clues, key) => {
    expect(matchField({ ...clues })).toBe(key);
  });

  it('splits attribute names', () => {
    expect(splitWords('candidate[homeZip_code]')).toBe('candidate home zip code');
  });
});

describe('dropdowns built from divs', () => {
  const form = (html: string) => {
    document.body.innerHTML = `<input aria-label="First name"><input aria-label="Last name">
      <input aria-label="Email">${html}`;
  };
  const fillOne = async () =>
    generic.fill(document, { ...profile() }, { comboboxTimeoutMs: 60, settleMs: 10 });

  it('reads an older react-select, whose options have no role', async () => {
    form(`
      <label for="s">State</label>
      <div class="x-control"><input id="s" role="combobox" aria-readonly="true"
        aria-describedby="react-select-2-placeholder"></div><div id="menu"></div>`);
    const menu = q('#menu');
    q('#s').addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowDown') return;
      menu.innerHTML = ['New Jersey', 'New York']
        .map((t, i) => `<div id="react-select-2-option-${i}">${t}</div>`)
        .join('');
      menu.onclick = (c) => {
        q('.x-control').dataset.picked = (c.target as HTMLElement).textContent!;
        menu.innerHTML = '';
      };
    });
    await fillOne();
    expect(q('.x-control').dataset.picked).toBe('New York');
  });

  it('never leaves an option it did not choose', async () => {
    // This list swaps whatever is typed or clicked for "No".
    form(`
      <label for="g">Gender</label><input id="g" role="combobox" aria-controls="l">
      <ul id="l"></ul>`);
    let clicked = false;
    q('#g').addEventListener('click', () => {
      q('#l').innerHTML = '<li role="option">Prefer not to say</li><li role="option">No</li>';
      q('#l').onclick = () => {
        clicked = true;
        q('#l').innerHTML = '';
        q('#g').value = 'No';
      };
    });
    const result = await fillOne();
    expect(q('#g').value).toBe('');
    expect(clicked).toBe(true);
    expect(result.filled).toBe(3); // the names and the email
  });
});
