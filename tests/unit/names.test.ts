import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { lever } from '@/adapters/lever';
import { workday } from '@/adapters/workday';
import { candidatesFor, hasPreferredName, valueFor } from '@/core/answers';
import { emptyProfile, type Profile } from '@/core/profile';
import { matchLabel } from '@/matcher';

/** Several given names and several surnames; goes by a shorter name. */
function profile(): Profile {
  const p = emptyProfile();
  p.contact.firstName = 'Maria';
  p.contact.lastName = 'Garcia';
  p.legalName = { first: 'Maria Luisa', middle: '', last: 'Garcia Lopez de la Vega' };
  return p;
}

describe('which name a label asks for', () => {
  it.each([
    ['First Name', 'contact.firstName'],
    ['Last Name', 'contact.lastName'],
    ['Preferred First Name', 'contact.firstName'],
    ['Preferred name', 'contact.firstName'],
    ['Legal First Name', 'legalName.first'],
    ['Given Name(s)', 'legalName.first'],
    ['Middle Name', 'legalName.middle'],
    ['Legal Last Name', 'legalName.last'],
    ['Family Name(s)', 'legalName.last'],
    ['Surname', 'legalName.last'],
    ['Full legal name', 'name.legalFull'],
    ['Legal Name', 'name.legalFull'],
    ['Name', 'name.preferredFull'],
    ['Full name', 'name.preferredFull'],
    ['Preferred First & Last Name', 'name.preferredFull'],
  ])('%s', (label, key) => {
    expect(matchLabel(label)).toBe(key);
  });

  it('does not take "Name pronunciation" for a name', () => {
    expect(matchLabel('Name pronunciation')).toBeNull();
  });
});

describe('name values', () => {
  it('keeps every given name and surname', () => {
    const p = profile();
    expect(valueFor('legalName.first', p)).toBe('Maria Luisa');
    expect(valueFor('legalName.last', p)).toBe('Garcia Lopez de la Vega');
    expect(valueFor('name.legalFull', p)).toBe('Maria Luisa Garcia Lopez de la Vega');
    expect(valueFor('name.preferredFull', p)).toBe('Maria Garcia');
    expect(hasPreferredName(p)).toBe(true);
  });

  it('uses the preferred name when no legal name is set', () => {
    const p = emptyProfile();
    p.contact.firstName = 'Ada';
    p.contact.lastName = 'Lovelace';
    expect(candidatesFor('legalName.first', p)).toEqual(['Ada']);
    expect(valueFor('name.legalFull', p)).toBe('Ada Lovelace');
    expect(hasPreferredName(p)).toBe(false);
  });

  it('includes a middle name in the legal full name', () => {
    const p = profile();
    p.legalName.middle = 'Isabel';
    expect(valueFor('name.legalFull', p)).toBe('Maria Luisa Isabel Garcia Lopez de la Vega');
  });

  it('does not count a middle name alone as going by another name', () => {
    const p = emptyProfile();
    p.contact.firstName = 'John';
    p.contact.lastName = 'Smith';
    p.legalName = { first: 'John', middle: 'Paul', last: 'Smith' };
    expect(hasPreferredName(p)).toBe(false);
  });
});

describe('legal vs preferred on real forms', () => {
  it('Workday (real NVIDIA page): legal section gets the legal name, preferred section the preferred', async () => {
    document.documentElement.innerHTML = readFileSync(
      resolve(process.cwd(), 'tests/fixtures/workday/nvidia-my-information.html'),
      'utf-8',
    );
    for (const id of [
      'name--legalName--firstName',
      'name--legalName--lastName',
      'name--preferredName--firstName',
      'name--preferredName--lastName',
    ]) {
      (document.getElementById(id) as HTMLInputElement).value = '';
    }
    await workday.fill(document, profile(), { comboboxTimeoutMs: 50 });
    const v = (id: string) => (document.getElementById(id) as HTMLInputElement).value;
    expect(v('name--legalName--firstName')).toBe('Maria Luisa');
    expect(v('name--legalName--lastName')).toBe('Garcia Lopez de la Vega');
    expect(v('name--preferredName--firstName')).toBe('Maria');
    expect(v('name--preferredName--lastName')).toBe('Garcia');
  });

  it('Workday: ticks "I have a preferred name" when the names differ, then fills what appears', async () => {
    document.body.innerHTML = `<div data-automation-id="applyFlowMyInfoPage">
      <div data-automation-id="formField-preferredCheck" data-fkit-id="name--preferredCheck">
        <label for="name--preferredCheck">I have a preferred name</label>
        <input type="checkbox" id="name--preferredCheck">
      </div></div>`;
    const box = document.getElementById('name--preferredCheck') as HTMLInputElement;
    // Like Workday: ticking the box reveals the preferred-name fields.
    box.addEventListener('click', () => {
      document.querySelector('[data-automation-id="applyFlowMyInfoPage"]')!.insertAdjacentHTML(
        'beforeend',
        `<div data-automation-id="formField-preferredName--firstName" data-fkit-id="name--preferredName--firstName">
           <label for="pf">First Name*</label><input type="text" id="pf"></div>
         <div data-automation-id="formField-preferredName--lastName" data-fkit-id="name--preferredName--lastName">
           <label for="pl">Last Name*</label><input type="text" id="pl"></div>`,
      );
    });
    await workday.fill(document, profile(), { comboboxTimeoutMs: 50 });
    expect(box.checked).toBe(true);
    expect((document.getElementById('pf') as HTMLInputElement).value).toBe('Maria');
    expect((document.getElementById('pl') as HTMLInputElement).value).toBe('Garcia');
  });

  it('Workday: leaves "I have a preferred name" alone when there is no preferred name', async () => {
    document.body.innerHTML = `<div data-automation-id="formField-preferredCheck" data-fkit-id="name--preferredCheck">
        <label for="c">I have a preferred name</label><input type="checkbox" id="c"></div>`;
    const p = emptyProfile();
    p.contact.firstName = 'Ada';
    p.contact.lastName = 'Lovelace';
    await workday.fill(document, p, { comboboxTimeoutMs: 50 });
    expect((document.getElementById('c') as HTMLInputElement).checked).toBe(false);
  });

  it('Lever (real CesiumAstro form): full name is preferred, the disability signature is legal', async () => {
    document.documentElement.innerHTML = readFileSync(
      resolve(process.cwd(), 'tests/fixtures/lever/cesiumastro.html'),
      'utf-8',
    );
    await lever.fill(document, profile(), { comboboxTimeoutMs: 0 });
    const v = (name: string) => document.querySelector<HTMLInputElement>(`[name="${name}"]`)!.value;
    expect(v('name')).toBe('Maria Garcia');
    expect(v('eeo[disabilitySignature]')).toBe('Maria Luisa Garcia Lopez de la Vega');
  });
});
