import { bestOption, candidatesFor, savedAnswerFor } from '@/core/answers';
import { attachFile, labelFor, setInputValue, waitFor } from '@/core/dom';
import type { Profile, ProfileKey } from '@/core/profile';
import { matchLabel } from '@/matcher';
import type { Adapter, FieldKind, FillOptions, FillResult, ScannedField } from '../types';
import { selectRadio, setText } from '../widgets';

/**
 * Lever (jobs.lever.co/<company>/<posting id>/apply). One server-rendered page.
 * Each question is an .application-question with an .application-label; fixed fields have
 * fixed names (name, email, phone, location, org, urls[LinkedIn], eeo[gender], …) and
 * custom questions are cards[<uuid>][fieldN], matched by their label. Markup captured from
 * live forms on 2026-11-28 (BestEgg, CesiumAstro, SimbeRobotics); see tests/fixtures/lever/.
 */

type Special = 'today' | 'location';

const FIXED_NAMES: Record<string, ProfileKey | Special> = {
  name: 'name.preferredFull',
  email: 'contact.email',
  phone: 'contact.phone',
  location: 'location',
  org: 'work.currentCompany',
  'urls[LinkedIn]': 'contact.linkedin',
  'urls[GitHub]': 'contact.github',
  'urls[Portfolio]': 'contact.website',
  'eeo[gender]': 'eeo.gender',
  'eeo[race]': 'eeo.race',
  'eeo[veteran]': 'eeo.veteran',
  'eeo[disability]': 'eeo.disability',
  // A signature on a federal form: the legal name.
  'eeo[disabilitySignature]': 'name.legalFull',
  'eeo[disabilitySignatureDate]': 'today',
};

const CONSENT = /terms|agree|consent|acknowledge|certify|attest|i confirm|privacy (policy|notice)/i;
const OPT_IN = /sms|text message|opt.?in|newsletter|job alert|talent community|marketing/i;

interface LeverField extends ScannedField {
  name: string;
  wrapper: HTMLElement;
  special: Special | null;
  consent: boolean;
}

export const lever: Adapter = {
  name: 'lever',
  resumeFirst: 'inline',

  detect(url) {
    return /^jobs\.(eu\.)?lever\.co$/.test(url.hostname);
  },

  scanFields(dom) {
    return scan(dom);
  },

  fill(dom, profile, options) {
    return fillForm(dom, profile, options);
  },

  /** Attaches the resume, then waits while Lever reads it and pre-fills fields. */
  async attachResume(dom, file) {
    const input = dom.querySelector<HTMLInputElement>(
      'input#resume-upload-input, input[name="resume"]',
    );
    if (!input) return false;
    const box = input.closest('.application-question') ?? input.parentElement!;
    const shown = () => (box.querySelector('.filename')?.textContent ?? '').trim();
    if (shown()) return true; // already attached
    if (!attachFile(input, file)) return false;
    // "Analyzing resume..." then "Success!" or "Couldn't auto-read resume."; give it time.
    const visible = (sel: string) => {
      const el = box.querySelector<HTMLElement>(sel);
      return !!el && el.offsetParent !== null;
    };
    await waitFor(
      () =>
        shown() !== '' || visible('.resume-upload-success') || visible('.resume-upload-failure'),
      4000,
    );
    await waitFor(() => !visible('.resume-upload-working'), 15000);
    return true;
  },
};

function scan(dom: Document): LeverField[] {
  const form = dom.querySelector('form#application-form, form[action*="/apply"]') ?? dom;
  const fields: LeverField[] = [];
  const seen = new Set<string>();
  const controls = form.querySelectorAll<HTMLElement>(
    'input:not([type="hidden"]):not([type="submit"]), select, textarea',
  );
  for (const el of controls) {
    const name = el.getAttribute('name') ?? el.id;
    if (!name || seen.has(name) || /captcha/i.test(name)) continue;
    seen.add(name);
    const wrapper =
      el.closest<HTMLElement>('.application-question') ?? el.parentElement ?? (el as HTMLElement);
    const kind = kindOf(el, form, name);
    if (!kind) continue;
    const labelEl = wrapper.querySelector('.application-label');
    const label =
      (labelEl?.querySelector('.text') ?? labelEl)?.textContent
        ?.replace(/✱|\*/g, '')
        .replace(/\s+/g, ' ')
        .trim() ??
      // "Additional information" sits outside the question blocks with a plain <label for>.
      (kind === 'textarea' ? labelFor(el) : '');
    if (OPT_IN.test(label)) continue;

    const fixed = FIXED_NAMES[name];
    const special = fixed === 'today' || fixed === 'location' ? fixed : null;
    const boxes = form.querySelectorAll(`input[type="checkbox"][name="${quoteAttr(name)}"]`);
    const consent =
      boxes.length === 1 &&
      (CONSENT.test(label) || CONSENT.test(boxes[0]!.closest('label')?.textContent ?? ''));
    fields.push({
      name,
      wrapper,
      special,
      consent,
      element: kind === 'radio' ? wrapper : el,
      kind,
      label,
      required:
        !!wrapper.querySelector('.required') ||
        el.hasAttribute('required') ||
        wrapper.classList.contains('required-field') ||
        !!wrapper.querySelector('.required-field'),
      key: special ? null : ((fixed as ProfileKey | undefined) ?? matchLabel(label)),
    });
  }
  return fields;
}

function kindOf(el: HTMLElement, form: ParentNode, name: string): FieldKind | null {
  if (el instanceof HTMLSelectElement) return 'dropdown';
  if (el instanceof HTMLTextAreaElement) return 'textarea';
  const type = (el as HTMLInputElement).type;
  if (type === 'file') return 'file';
  if (type === 'radio' || type === 'checkbox') {
    // A group of radios or checkboxes sharing one name is one question.
    return form.querySelectorAll(`input[name="${quoteAttr(name)}"]`).length > 0 ? 'radio' : null;
  }
  if (['text', 'email', 'tel', 'number', 'url', ''].includes(type)) return 'text';
  return null;
}

function quoteAttr(value: string): string {
  return value.replace(/["\\]/g, '\\$&');
}

const PLACEHOLDER = /^\s*(select|choose)\b|^\s*$/i;

function hasValue(f: LeverField): boolean {
  const el = f.element;
  if (f.kind === 'radio') return !!f.wrapper.querySelector('input:checked');
  if (el instanceof HTMLSelectElement)
    return el.value !== '' && !PLACEHOLDER.test(el.selectedOptions[0]?.textContent ?? '');
  return (el as HTMLInputElement).value.trim() !== '';
}

function answersFor(f: LeverField, profile: Profile): string[] {
  if (f.special === 'today') {
    const d = new Date();
    const p = (x: number) => String(x).padStart(2, '0');
    return [`${p(d.getMonth() + 1)}/${p(d.getDate())}/${d.getFullYear()}`];
  }
  if (f.special === 'location') {
    const { city, state, country } = profile.contact;
    const full = [city, state, country].filter(Boolean).join(', ');
    return city ? [...new Set([full, city])] : [];
  }
  const fromProfile = f.key ? candidatesFor(f.key, profile, f.label) : [];
  if (fromProfile.length) return fromProfile;
  const saved = savedAnswerFor(f.label, profile);
  return saved ? [saved] : [];
}

function selectNative(select: HTMLSelectElement, answers: string[]): boolean {
  const texts = [...select.options].map((o) => o.textContent ?? '');
  for (const a of answers) {
    const i = bestOption(a, texts);
    if (i >= 0 && !PLACEHOLDER.test(texts[i]!)) {
      select.selectedIndex = i;
      select.dispatchEvent(new Event('input', { bubbles: true }));
      select.dispatchEvent(new Event('change', { bubbles: true }));
      return true;
    }
  }
  return false;
}

/**
 * Lever's location box searches a place list and stores the pick in a hidden
 * selectedLocation field. Type the city, pick the best result; if none appears, the typed
 * text stays (the form accepts it).
 */
async function fillLocation(input: HTMLInputElement, answers: string[], timeoutMs: number) {
  const box = input.closest('.application-question') ?? input.parentElement!;
  const query = answers[answers.length - 1]!; // the city alone searches best
  input.focus();
  setInputValue(input, query);
  // Lever starts the search on keydown and checks keyCode, which `new KeyboardEvent`
  // leaves at 0 (found on live forms, 2026-11-28).
  const key = new KeyboardEvent('keydown', { key: query.slice(-1), bubbles: true });
  const code = query.toUpperCase().charCodeAt(query.length - 1);
  Object.defineProperty(key, 'keyCode', { get: () => code });
  Object.defineProperty(key, 'which', { get: () => code });
  input.dispatchEvent(key);
  const results = await waitFor(() => {
    const found = [...box.querySelectorAll<HTMLElement>('.dropdown-results > *')];
    return found.length ? found : null;
  }, timeoutMs);
  if (results) {
    const texts = results.map((r) => r.textContent ?? '');
    let i = -1;
    for (const a of answers) if ((i = bestOption(a, texts)) >= 0) break;
    // No match: the typed city stays, rather than picking some other place.
    for (const type of ['mousedown', 'mouseup', 'click']) {
      results[i]?.dispatchEvent(
        new MouseEvent(type, { bubbles: true, cancelable: true, button: 0 }),
      );
    }
  }
  input.blur();
  return true;
}

async function fillForm(
  dom: Document,
  profile: Profile,
  { comboboxTimeoutMs = 3000 }: FillOptions = {},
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
    let ok = false;
    if (answers.length) {
      if (f.special === 'location')
        ok = await fillLocation(f.element as HTMLInputElement, answers, comboboxTimeoutMs);
      else if (f.kind === 'radio') ok = selectRadio(f.wrapper, answers);
      else if (f.kind === 'dropdown') ok = selectNative(f.element as HTMLSelectElement, answers);
      else {
        setText(f.element as HTMLInputElement, answers[0]!);
        ok = true;
      }
    }
    if (ok) filled++;
    else if (f.required) unfilled.push(f);
  }
  return { filled, unfilled, noAnswer };
}
