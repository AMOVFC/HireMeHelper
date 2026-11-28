import { bestOption, candidatesFor, savedAnswerFor } from '@/core/answers';
import { attachFile, setInputValue, waitFor } from '@/core/dom';
import type { Profile, ProfileKey } from '@/core/profile';
import { matchLabel } from '@/matcher';
import type { Adapter, FieldKind, FillOptions, FillResult, ScannedField } from '../types';
import { selectRadio, setText } from '../widgets';

/**
 * iCIMS (<portal>.icims.com). The form lives in an iframe (#icims_content_iframe) at the
 * same URL with in_iframe=1; the content script runs in that frame.
 *
 * Steps: email (with an hCaptcha the user passes), Candidate Profile (creates an account;
 * the user types the password), question pages, EEO. The Submit button comes on a question
 * page with no review after it, so the user presses it.
 *
 * Verified live (2026-11-28): the job page, its iframe and the email step. The profile and
 * question pages sit behind the captcha; their markup follows open-source notes from live
 * runs (Oct–Nov 2026) and is not yet verified here. See docs/adapters/icims.md.
 */

const FIXED_IDS: Record<string, ProfileKey> = {
  email: 'contact.email',
  'PersonProfileFields.Login': 'contact.email',
  'PersonProfileFields.Email': 'contact.email',
  'PersonProfileFields.FirstName': 'contact.firstName',
  'PersonProfileFields.LastName': 'contact.lastName',
};

const CONSENT = /terms|agree|accept|consent|acknowledge|certify|attest|privacy|gdpr/i;
const OPT_IN = /sms|text message|opt.?in|newsletter|job alert|talent community|marketing/i;
const PLACEHOLDER_OPTION = /make a selection|^\s*select\b|^\s*-+\s*$|^\s*$/i;

interface IcimsField extends ScannedField {
  id: string;
  /** Fields the user fills themselves: consents, passwords. Outlined when required. */
  userOnly: boolean;
}

export const icims: Adapter = {
  name: 'icims',
  multiStep: true,
  resumeFirst: 'reload',

  detect(url) {
    return /(^|\.)icims\.com$/.test(url.hostname);
  },

  scanFields(dom) {
    return scan(dom);
  },

  describePage(dom) {
    if (dom.getElementById('enterEmailSubmitButton')) return 'Email';
    if (dom.querySelector('form#cpForm, form[name="cpForm"]')) return 'Candidate Profile';
    const heading = dom.querySelector('.iCIMS_Header, h1, h2');
    return heading?.textContent?.trim().slice(0, 60) || null;
  },

  hasResume(dom) {
    const input = resumeInput(dom);
    if (!input) return false;
    if (input.files && input.files.length > 0) return true;
    const row = input.closest('.iCIMS_TableRow, .form-group, fieldset') ?? input.parentElement;
    return /replace resume|\.(pdf|docx?|rtf|txt)\b/i.test(row?.textContent ?? '');
  },

  fill(dom, profile, options) {
    return fillForm(dom, profile, options);
  },

  async attachResume(dom, file) {
    const input = resumeInput(dom);
    if (!input) return false;
    if (this.hasResume!(dom)) return true;
    return attachFile(input, file);
  },
};

function resumeInput(dom: Document): HTMLInputElement | null {
  return (
    (dom.getElementById('PortalProfileFields.Resume_File') as HTMLInputElement | null) ??
    dom.querySelector<HTMLInputElement>(
      'input[type="file"][id*="esume" i], input[type="file"][name*="esume" i]',
    )
  );
}

// ---------------------------------------------------------------------------- scanning

function scan(dom: Document): IcimsField[] {
  const fields: IcimsField[] = [];
  const grouped = new Set<Element>();

  // Radio and checkbox groups first: a fieldset with a legend is one question.
  for (const set of dom.querySelectorAll<HTMLElement>('fieldset')) {
    if (inIgnoredForm(set)) continue;
    const inputs = set.querySelectorAll('input[type="radio"], input[type="checkbox"]');
    if (inputs.length === 0) continue;
    inputs.forEach((i) => grouped.add(i));
    const raw = set.querySelector('legend')?.textContent ?? '';
    const label = clean(raw);
    if (OPT_IN.test(label)) continue;
    const single = inputs.length === 1;
    fields.push({
      id: set.id || label,
      element: set,
      kind: 'radio',
      label,
      required: isRequiredLabel(raw, set),
      userOnly: single && CONSENT.test(label),
      key: matchLabel(label),
    });
  }

  const controls = dom.querySelectorAll<HTMLElement>(
    'input:not([type="hidden"]):not([type="submit"]):not([type="button"]), select, textarea',
  );
  for (const el of controls) {
    if (grouped.has(el) || inIgnoredForm(el)) continue;
    if (/captcha/i.test(el.id) || /captcha/i.test(el.getAttribute('name') ?? '')) continue;
    const kind = kindOf(el);
    if (!kind) continue;
    const labelEl = el.id ? dom.querySelector(`label[for="${quoteAttr(el.id)}"]`) : null;
    const raw = labelEl?.textContent ?? el.getAttribute('aria-label') ?? '';
    const label = clean(raw);
    if (OPT_IN.test(label)) continue;
    const isPassword = (el as HTMLInputElement).type === 'password';
    const isConsentBox =
      (el as HTMLInputElement).type === 'checkbox' &&
      (/^accept_/.test(el.id) || CONSENT.test(label));
    fields.push({
      id: el.id,
      element: el,
      kind,
      label,
      required:
        isRequiredLabel(raw, el) ||
        el.hasAttribute('required') ||
        el.getAttribute('aria-required') === 'true',
      userOnly: isPassword || isConsentBox,
      key: FIXED_IDS[el.id] ?? matchLabel(label),
    });
  }
  return fields;
}

function kindOf(el: HTMLElement): FieldKind | null {
  if (el instanceof HTMLSelectElement) return 'dropdown';
  if (el instanceof HTMLTextAreaElement) return 'textarea';
  const type = (el as HTMLInputElement).type;
  if (type === 'file') return 'file';
  if (type === 'checkbox') return 'checkbox';
  if (['text', 'email', 'tel', 'number', 'url', 'password', ''].includes(type)) return 'text';
  return null;
}

/** The job-search box sits on the same page as the form; skip it. */
function inIgnoredForm(el: Element): boolean {
  const form = el.closest('form');
  return (
    !!form && (form.id === 'jobSearch' || /\/search\b/.test(form.getAttribute('action') ?? ''))
  );
}

function clean(label: string): string {
  return label
    .replace(/\u00a0/g, ' ')
    .replace(/\*|\(required\)/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function isRequiredLabel(raw: string, el: Element): boolean {
  return (
    /\*/.test(raw) ||
    !!el.querySelector?.('.iCIMS_Required') ||
    !!el.ownerDocument.querySelector(
      `label[for="${quoteAttr((el as HTMLElement).id)}"] .iCIMS_Required`,
    )
  );
}

function quoteAttr(value: string): string {
  return value.replace(/["\\]/g, '\\$&');
}

// ----------------------------------------------------------------------------- filling

function hasValue(f: IcimsField): boolean {
  const el = f.element;
  if (f.kind === 'radio') return !!el.querySelector('input:checked');
  if (f.kind === 'checkbox') return (el as HTMLInputElement).checked;
  if (el instanceof HTMLSelectElement) {
    const opt = el.selectedOptions[0];
    return !!opt && el.value !== '' && !PLACEHOLDER_OPTION.test(opt.textContent ?? '');
  }
  return (el as HTMLInputElement).value.trim() !== '';
}

/**
 * iCIMS hides the native <select> behind its own searchable dropdown
 * (#<id>_icimsDropdown → input[aria-controls="<id>_dropdown-results"] →
 * li[id^="result-selectable_<id>_"]). The native select is what the form posts, so it is
 * always set; the widget is driven too so the page shows the choice.
 */
async function selectDropdown(
  select: HTMLSelectElement,
  answers: string[],
  timeoutMs: number,
): Promise<boolean> {
  const options = [...select.options];
  const texts = options.map((o) => o.textContent ?? '');
  let index = -1;
  let answer = '';
  for (const a of answers) {
    index = bestOption(a, texts);
    if (index >= 0 && !PLACEHOLDER_OPTION.test(texts[index]!)) {
      answer = a;
      break;
    }
    index = -1;
  }
  if (index < 0) return false;

  const doc = select.ownerDocument;
  const widget = doc.getElementById(`${select.id}_icimsDropdown`);
  if (widget) {
    widget.click();
    const search = await waitFor(
      () =>
        doc.querySelector<HTMLInputElement>(
          `input[aria-controls="${quoteAttr(select.id)}_dropdown-results"]`,
        ),
      Math.min(timeoutMs, 800),
    );
    if (search) {
      setInputValue(search, texts[index]!.trim());
      const items = await waitFor(() => {
        const found = [
          ...doc.querySelectorAll<HTMLElement>(
            `li[id^="result-selectable_${quoteAttr(select.id)}_"]`,
          ),
        ];
        return found.length ? found : null;
      }, timeoutMs);
      const item =
        items?.[
          bestOption(
            answer,
            items.map((i) => i.textContent ?? ''),
          )
        ];
      item?.click();
    }
  }

  // Make sure the posted value is right, whatever the widget did.
  if (select.selectedIndex !== index) {
    select.selectedIndex = index;
    select.dispatchEvent(new Event('input', { bubbles: true }));
    select.dispatchEvent(new Event('change', { bubbles: true }));
  }
  return true;
}

function answersFor(f: IcimsField, profile: Profile): string[] {
  const fromProfile = f.key ? candidatesFor(f.key, profile, f.label) : [];
  if (fromProfile.length) return fromProfile;
  const saved = savedAnswerFor(f.label, profile);
  return saved ? [saved] : [];
}

async function fillForm(
  dom: Document,
  profile: Profile,
  { comboboxTimeoutMs = 2000 }: FillOptions = {},
): Promise<FillResult> {
  let filled = 0;
  const unfilled: ScannedField[] = [];
  const noAnswer: string[] = [];
  for (const f of scan(dom)) {
    if (f.kind === 'file') continue;
    if (f.userOnly) {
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
      if (f.kind === 'radio') ok = selectRadio(f.element, answers);
      else if (f.kind === 'dropdown')
        ok = await selectDropdown(f.element as HTMLSelectElement, answers, comboboxTimeoutMs);
      else if (f.kind === 'checkbox') {
        if (/^(yes|true)$/i.test(answers[0]!)) (f.element as HTMLInputElement).click();
        ok = true;
      } else {
        setText(f.element as HTMLInputElement, answers[0]!);
        ok = true;
      }
    }
    if (ok) filled++;
    else if (f.required) unfilled.push(f);
  }
  return { filled, unfilled, noAnswer };
}
