import { candidatesFor, savedAnswerFor, bestOption } from '@/core/answers';
import { attachFile, setInputValue, waitFor } from '@/core/dom';
import type { Profile, ProfileKey } from '@/core/profile';
import { parseDate } from '@/core/dates';
import { matchLabel } from '@/matcher';
import type { Adapter, FieldKind, FillOptions, FillResult, ScannedField } from '../types';
import { selectRadio, setText } from '../widgets';

/**
 * Ashby (jobs.ashbyhq.com/<company>/<job id>/application). One page, rendered by React.
 * Every question sits in a [data-field-path] block with a .ashby-application-form-question-title;
 * built-in fields have fixed paths (_systemfield_name, _systemfield_eeoc_gender, …), custom
 * questions get UUIDs and are matched by their title. Markup captured from live forms on
 * 2026-11-28 (Sierra, Etched, Commure); see tests/fixtures/ashby/.
 */

const SYSTEM_FIELDS: Record<string, ProfileKey> = {
  // Ashby's built-in name is one box for the full name; its label says which name it wants.
  _systemfield_name: 'name.preferredFull',
  _systemfield_email: 'contact.email',
  _systemfield_phone: 'contact.phone',
  _systemfield_location: 'contact.city',
  _systemfield_eeoc_gender: 'eeo.gender',
  _systemfield_eeoc_race: 'eeo.race',
  _systemfield_eeoc_veteran_status: 'eeo.veteran',
  _systemfield_eeoc_disability_status: 'eeo.disability',
};

const CONSENT = /terms|agree|consent|acknowledge|certify|attest|i confirm|privacy (policy|notice)/i;
const OPT_IN = /sms|text message|opt.?in|newsletter|job alert|talent community|marketing/i;

interface AshbyField extends ScannedField {
  entry: HTMLElement;
  path: string;
  consent: boolean;
}

export const ashby: Adapter = {
  name: 'ashby',

  detect(url) {
    return url.hostname === 'jobs.ashbyhq.com';
  },

  scanFields(dom) {
    return scan(dom);
  },

  fill(dom, profile, options) {
    return fillForm(dom, profile, options);
  },

  async attachResume(dom, file) {
    // Only the Resume field. The unlabeled file input at the top of the page is Ashby's
    // "autofill from resume" uploader, which would overwrite answers.
    const input = dom.querySelector<HTMLInputElement>('input[type="file"]#_systemfield_resume');
    if (!input) return false;
    const entry = input.closest('[data-field-path]') ?? input.parentElement!;
    const done = () =>
      (entry.textContent ?? '').includes(file.name) ||
      !!entry.querySelector('[class*="fileName"], [class*="file-name"]');
    if (done()) return true;
    if (!attachFile(input, file)) return false;
    await waitFor(done, 3000);
    return true;
  },
};

function scan(dom: Document): AshbyField[] {
  const fields: AshbyField[] = [];
  for (const entry of dom.querySelectorAll<HTMLElement>('[data-field-path]')) {
    // Nested blocks: keep the innermost.
    if (entry.querySelector('[data-field-path]')) continue;
    const path = entry.getAttribute('data-field-path')!;
    const title = entry.querySelector('.ashby-application-form-question-title');
    const label = (title?.textContent ?? '')
      .replace(/\u00a0/g, ' ')
      .replace(/\*\s*$/, '')
      .trim();
    const control = controlOf(entry);
    if (!control || OPT_IN.test(label)) continue;

    const required =
      /required/i.test(title?.className ?? '') ||
      !!entry.querySelector('input[required], textarea[required]');
    const options = [...entry.querySelectorAll('label')].map((l) => l.textContent ?? '');
    const consent =
      control.kind === 'radio' &&
      entry.querySelectorAll('input[type="checkbox"]').length === 1 &&
      (CONSENT.test(label) || options.some((o) => CONSENT.test(o)));

    const system = SYSTEM_FIELDS[path];
    fields.push({
      entry,
      path,
      element: control.element,
      kind: control.kind,
      label,
      required,
      consent,
      key:
        system === 'name.preferredFull' && matchLabel(label) === 'name.legalFull'
          ? 'name.legalFull'
          : (system ?? matchLabel(label)),
    });
  }
  return fields;
}

function controlOf(entry: HTMLElement): { kind: FieldKind; element: HTMLElement } | null {
  const q = <T extends HTMLElement>(s: string) => entry.querySelector<T>(s);
  const yesno = q('.ashby-application-form-input-yesno');
  if (yesno) return { kind: 'yesno', element: yesno };
  const file = q<HTMLInputElement>('input[type="file"]');
  if (file) return { kind: 'file', element: file };
  const auto = q<HTMLInputElement>('input[role="combobox"]');
  if (auto) return { kind: 'prompt', element: auto };
  const date = q<HTMLInputElement>('input.ashby-application-form-input-date');
  if (date) return { kind: 'date', element: date };
  if (q('input[type="radio"], input[type="checkbox"]')) return { kind: 'radio', element: entry };
  const area = q<HTMLTextAreaElement>('textarea');
  if (area) return { kind: 'textarea', element: area };
  const text = q<HTMLInputElement>(
    'input[type="text"], input[type="email"], input[type="tel"], input[type="number"], input[type="url"], input:not([type])',
  );
  if (text) return { kind: 'text', element: text };
  return null;
}

function answersFor(f: AshbyField, profile: Profile): string[] {
  const fromProfile = f.key ? candidatesFor(f.key, profile, f.label) : [];
  if (fromProfile.length) return fromProfile;
  const saved = savedAnswerFor(f.label, profile);
  return saved ? [saved] : [];
}

function hasValue(f: AshbyField): boolean {
  switch (f.kind) {
    case 'text':
    case 'textarea':
    case 'prompt':
    case 'date': {
      const v = (f.element as HTMLInputElement).value.trim();
      return v !== '' && v !== 'undefined';
    }
    case 'yesno':
      return !!f.element.querySelector('[aria-pressed="true"]');
    case 'radio':
      return !!f.entry.querySelector('input:checked');
    default:
      return false;
  }
}

async function fillOne(f: AshbyField, answers: string[], timeoutMs: number): Promise<boolean> {
  switch (f.kind) {
    case 'text':
    case 'textarea':
      setText(f.element as HTMLInputElement, answers[0]!);
      return true;
    case 'yesno': {
      const yes = /^(yes|true)$/i.test(answers[0]!);
      const no = /^(no|false)$/i.test(answers[0]!);
      if (!yes && !no) return false;
      f.element.querySelector<HTMLElement>(`[data-option="${yes ? 'yes' : 'no'}"]`)?.click();
      // React re-renders aria-pressed a moment after the click.
      return !!(await waitFor(() => f.element.querySelector('[aria-pressed="true"]'), 500));
    }
    case 'radio':
      return selectRadio(f.entry, answers);
    case 'prompt':
      return selectAutocomplete(f.element as HTMLInputElement, answers, timeoutMs);
    case 'date': {
      const d = parseDate(answers[0]);
      // A graduation year alone isn't a date; leave it rather than invent a month.
      if (!d?.month) return false;
      const text = `${String(d.month).padStart(2, '0')}/${String(d.day ?? 1).padStart(2, '0')}/${d.year}`;
      const input = f.element as HTMLInputElement;
      input.focus();
      setInputValue(input, text);
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      input.blur();
      return true;
    }
    default:
      return false;
  }
}

/** Ashby's autocomplete: type, wait for [role=option] in its listbox, click the best. */
async function selectAutocomplete(
  input: HTMLInputElement,
  answers: string[],
  timeoutMs: number,
): Promise<boolean> {
  const doc = input.ownerDocument;
  for (const answer of answers) {
    input.focus();
    setInputValue(input, answer);
    const options = await waitFor(() => {
      const id = input.getAttribute('aria-controls');
      const root = (id && doc.getElementById(id)) || doc;
      const found = [...root.querySelectorAll<HTMLElement>('[role="option"]')];
      return found.length ? found : null;
    }, timeoutMs);
    if (!options) continue;
    const option =
      options[
        bestOption(
          answer,
          options.map((o) => o.textContent ?? ''),
        )
      ];
    if (!option) continue;
    for (const type of ['mousedown', 'mouseup', 'click']) {
      option.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, button: 0 }));
    }
    return true;
  }
  setInputValue(input, '');
  return false;
}

async function fillForm(
  dom: Document,
  profile: Profile,
  { comboboxTimeoutMs = 2500 }: FillOptions = {},
): Promise<FillResult> {
  let filled = 0;
  const unfilled: ScannedField[] = [];
  const noAnswer: string[] = [];
  for (const f of scan(dom)) {
    if (f.kind === 'file') continue;
    if (f.consent) {
      if (f.required && !hasValue(f)) unfilled.push(f);
      continue;
    }
    if (hasValue(f)) {
      filled++;
      continue;
    }
    const answers = answersFor(f, profile);
    if (!answers.length && f.key) noAnswer.push(f.label);
    const ok = answers.length > 0 && (await fillOne(f, answers, comboboxTimeoutMs));
    if (ok) filled++;
    else if (f.required) unfilled.push(f);
  }
  return { filled, unfilled, noAnswer };
}
