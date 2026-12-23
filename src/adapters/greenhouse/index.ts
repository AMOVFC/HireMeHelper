import { attachFile, isRequired, labelFor } from '@/core/dom';
import type { ProfileKey } from '@/core/profile';
import { matchLabel } from '@/matcher';
import { fillFields, isEmpty } from '../fill';
import { fillUntilItStays } from '../settle';
import type { Adapter, FieldKind, ScannedField } from '../types';

/** Greenhouse's fixed field ids. Custom questions are `question_<n>` and matched by label. */
const FIXED_IDS: Record<string, ProfileKey> = {
  first_name: 'contact.firstName',
  last_name: 'contact.lastName',
  email: 'contact.email',
  phone: 'contact.phone',
  country: 'contact.country',
  'candidate-location': 'contact.city',
  'school--0': 'education.school',
  'degree--0': 'education.degree',
  'discipline--0': 'education.major',
  'start-year--0': 'education.startYear',
  'start-month--0': 'education.startMonth',
  'end-year--0': 'education.endYear',
  'end-month--0': 'education.endMonth',
  gender: 'eeo.gender',
  hispanic_ethnicity: 'eeo.hispanic',
  race: 'eeo.race',
  veteran_status: 'eeo.veteran',
  disability_status: 'eeo.disability',
};

const CONSENT = /terms|agree|consent|acknowledge|certify|attest|i confirm|privacy (policy|notice)/i;

const CONTROLS = 'input[id]:not([type="hidden"]), textarea[id]';

export const greenhouse: Adapter = {
  name: 'greenhouse',

  detect(url) {
    return /(^|\.)greenhouse\.io$/.test(url.hostname);
  },

  scanFields(dom) {
    const fields: ScannedField[] = [];
    for (const el of dom.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>(CONTROLS)) {
      if (isNotAQuestion(el)) continue;
      const kind = kindOf(el);
      if (!kind) continue;
      const label = labelFor(el);
      const key = FIXED_IDS[el.id] ?? matchLabel(label);
      fields.push({ element: el, kind, label, key, required: isRequired(el) });
    }
    // Checkbox and radio questions: a fieldset with a legend.
    for (const set of dom.querySelectorAll<HTMLElement>('fieldset')) {
      const boxes = set.querySelectorAll('input[type="checkbox"], input[type="radio"]');
      if (boxes.length === 0) continue;
      const label = (set.querySelector('legend')?.textContent ?? '').replace(/\*\s*$/, '').trim();
      fields.push({
        element: set,
        kind: 'radio',
        label,
        key: matchLabel(label),
        required: isRequired(set) || !!set.querySelector('input[required]'),
        userOnly: boxes.length === 1 && CONSENT.test(set.textContent ?? ''),
      });
    }
    return fields;
  },

  fill(dom, profile, options) {
    return fillUntilItStays(
      () => this.scanFields(dom),
      (fields) => fillFields(fields, profile, options),
      isEmpty,
      options?.settleMs,
    );
  },

  async attachResume(dom, file) {
    const input = dom.querySelector<HTMLInputElement>('input[type="file"]#resume');
    return input ? attachFile(input, file) : false;
  },
};

/** Controls on the page that aren't application questions. */
function isNotAQuestion(el: HTMLElement): boolean {
  return (
    // "Enter manually" boxes for the resume and cover letter; the file is attached instead.
    el.id === 'resume_text' ||
    el.id === 'cover_letter_text' ||
    // The phone field's country-code search box (intl-tel-input).
    el.id.startsWith('iti-') ||
    el.closest('.iti__dropdown-content') !== null ||
    // reCAPTCHA's hidden response box.
    el.id.startsWith('g-recaptcha')
  );
}

function kindOf(el: HTMLInputElement | HTMLTextAreaElement): FieldKind | null {
  if (el instanceof HTMLTextAreaElement) return 'textarea';
  if (el.getAttribute('role') === 'combobox') return 'combobox';
  if (el.type === 'file') return el.id === 'resume' ? 'file' : null;
  if (['text', 'email', 'tel', 'url', ''].includes(el.type)) return 'text';
  return null;
}
