import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { workday } from '@/adapters/workday';
import { emptyProfile, type Profile } from '@/core/profile';

/*
 * A real Workday page: NVIDIA's "My Information" step, saved by the user mid-application
 * (personal details replaced with test values). Workday's scripts aren't in the file, so
 * the "How did you hear" search is given the behavior seen live: Enter (keyCode 13) opens a
 * results list; a category's children replace it; picking a leaf adds a chip.
 */

const html = readFileSync(
  resolve(process.cwd(), 'tests/fixtures/workday/nvidia-my-information.html'),
  'utf-8',
);

function wireSourceSearch({ inContainer }: { inContainer: boolean }) {
  const wrapper = document.querySelector<HTMLElement>('[data-fkit-id="source--source"]')!;
  const input = document.getElementById('source--source') as HTMLInputElement;
  const tree: Record<string, string[]> = {
    'Job Board': ['LinkedIn Jobs', 'Indeed'],
    'NVIDIA Website': [],
  };
  const popup = document.createElement('div');
  if (inContainer) popup.setAttribute('data-automation-id', 'activeListContainer');
  document.body.append(popup);
  const show = (items: string[]) => {
    popup.innerHTML = '';
    for (const item of items) {
      const p = document.createElement('p');
      p.setAttribute('data-automation-id', 'promptOption');
      p.textContent = item;
      p.addEventListener('click', () => {
        const kids = tree[item];
        if (kids?.length) return setTimeout(() => show(kids), 10);
        const chip = document.createElement('div');
        chip.setAttribute('data-automation-id', 'selectedItem');
        chip.textContent = item;
        wrapper.querySelector('[data-automation-id="multiSelectContainer"]')!.append(chip);
        popup.innerHTML = '';
      });
      popup.append(p);
    }
  };
  input.addEventListener('keydown', (e) => {
    if (e.keyCode !== 13) return;
    const q = input.value.toLowerCase();
    const leaves = Object.entries(tree).flatMap(([c, kids]) => (kids.length ? kids : [c]));
    setTimeout(
      () => show(q ? leaves.filter((l) => l.toLowerCase().includes(q)) : Object.keys(tree)),
      10,
    );
  });
  return wrapper;
}

function profile(): Profile {
  const p = emptyProfile();
  p.contact = { ...p.contact, firstName: 'Ada', lastName: 'Lovelace', country: 'United States' };
  p.misc = { ...p.misc, howDidYouHear: 'LinkedIn', previouslyWorkedHere: false };
  return p;
}

const chips = (fkit: string) =>
  [
    ...document.querySelectorAll(`[data-fkit-id="${fkit}"] [data-automation-id="selectedItem"]`),
  ].map((c) => c.textContent?.trim());

describe('workday on a real NVIDIA "My Information" page', () => {
  beforeEach(() => {
    document.documentElement.innerHTML = html;
  });

  it('names the step and maps its fields', () => {
    expect(workday.describePage?.(document)).toBe('My Information');
    const byId = Object.fromEntries(
      workday
        .scanFields(document)
        .map((f) => [f.element.id || (f as unknown as { id: string }).id, [f.kind, f.key]]),
    );
    expect(byId['source--source']).toEqual(['prompt', 'misc.howDidYouHear']);
    expect(byId['phoneNumber--countryPhoneCode']).toEqual(['prompt', 'contact.country']);
    expect(byId['country--country']).toEqual(['dropdown', 'contact.country']);
  });

  it('answers "previously worked here" and the source search, without touching the phone code chip', async () => {
    wireSourceSearch({ inContainer: true });
    const result = await workday.fill(document, profile(), { comboboxTimeoutMs: 300 });

    expect(
      (
        document.querySelector(
          'input[name="candidateIsPreviousWorker"][value="false"]',
        ) as HTMLInputElement
      ).checked,
    ).toBe(true);
    expect(chips('source--source')).toEqual(['LinkedIn Jobs']);
    expect(chips('phoneNumber--countryPhoneCode')).toHaveLength(1);
    expect(result.unfilled.map((f) => f.label)).toEqual([]);
  });

  it('ignores picked chips even when results come without a list container', async () => {
    wireSourceSearch({ inContainer: false });
    await workday.fill(document, profile(), { comboboxTimeoutMs: 300 });
    expect(chips('source--source')).toEqual(['LinkedIn Jobs']);
  });

  it('outlines both questions when the profile has no answer for them', async () => {
    const p = profile();
    p.misc = { ...p.misc, howDidYouHear: '', previouslyWorkedHere: null };
    const result = await workday.fill(document, p, { comboboxTimeoutMs: 100 });
    expect(result.unfilled.map((f) => f.label)).toEqual([
      'How Did You Hear About Us?',
      'Have you previously worked for NVIDIA as an employee or contractor?',
    ]);
  });
});

describe('reporting profile gaps', () => {
  it('names the fields the profile has no answer for (seen live: address left empty)', async () => {
    document.documentElement.innerHTML = html;
    for (const id of ['address--addressLine1', 'address--postalCode'])
      (document.getElementById(id) as HTMLInputElement).value = '';
    const result = await workday.fill(document, profile(), { comboboxTimeoutMs: 50 });
    expect(result.noAnswer).toEqual(expect.arrayContaining(['Address Line 1', 'Postal Code']));
  });
});
