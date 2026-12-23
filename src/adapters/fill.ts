import { candidatesFor, savedAnswerFor } from '@/core/answers';
import { liveCopy, selectComboboxOption, setInputValue } from '@/core/dom';
import { DECLINE, type Profile, type ProfileKey } from '@/core/profile';
import type { Pass } from './settle';
import type { FillOptions, ScannedField } from './types';
import { selectRadio } from './widgets';

/** Dropdowns whose answer is typed to search (long or remote option lists). */
const SEARCHED_KEYS = new Set<ProfileKey>([
  'contact.country',
  'contact.city',
  'education.school',
  'education.degree',
  'education.major',
]);

/**
 * Shared fill loop for adapters: answers each scanned field from the profile or saved
 * answers, never overwrites what the user already typed, and reports required fields
 * it could not answer. File inputs are left to `attachResume`.
 */
export async function fillFields(
  fields: ScannedField[],
  profile: Profile,
  { comboboxTimeoutMs = 2000 }: FillOptions = {},
): Promise<Pass<ScannedField>> {
  const done: ScannedField[] = [];
  const unfilled: ScannedField[] = [];
  const noAnswer: string[] = [];

  for (const scanned of fields) {
    const field = { ...scanned, element: liveCopy(scanned.element) };
    if (field.kind === 'file') continue;
    const el = field.element as HTMLInputElement | HTMLTextAreaElement;
    if (!isEmpty(field)) {
      done.push(field);
      continue;
    }
    if (field.userOnly) {
      if (field.required) unfilled.push(field);
      continue;
    }

    const saved = savedAnswerFor(field.label, profile);
    const candidates = field.key ? candidatesFor(field.key, profile, field.label) : [];
    if (candidates.length === 0 && saved !== null) candidates.push(saved);
    if (candidates.length === 0 && field.key) noAnswer.push(field.label);

    let ok = false;
    if (field.kind === 'radio') ok = selectRadio(field.element, candidates);
    else if (field.kind === 'combobox') {
      // Try the main answer, then each fallback, until the dropdown has one of them.
      for (const answer of candidates) {
        ok = await selectComboboxOption(el as HTMLInputElement, answer, {
          typeToSearch: field.key !== null && SEARCHED_KEYS.has(field.key) && answer !== DECLINE,
          timeoutMs: comboboxTimeoutMs,
        });
        if (ok) break;
      }
    } else if (candidates[0] !== undefined) {
      setInputValue(el, candidates[0]);
      ok = true;
    }

    if (ok) done.push(field);
    else if (field.required) unfilled.push(field);
  }
  return { filled: done.length, done, unfilled, noAnswer };
}

export function isEmpty({ kind, element }: ScannedField): boolean {
  if (kind === 'radio') return !element.querySelector('input:checked');
  return (element as HTMLInputElement).value.trim() === '' && !hasSelection(element);
}

/** react-select shows the chosen value in a sibling element, not in the input. */
export function hasSelection(el: HTMLElement): boolean {
  if (el.getAttribute('role') !== 'combobox') return false;
  const container = el.closest('.select__control, [class*="-control"]');
  return !!container?.querySelector(
    '.select__single-value, .select__multi-value, [class*="singleValue"], [class*="multiValue"]',
  );
}
