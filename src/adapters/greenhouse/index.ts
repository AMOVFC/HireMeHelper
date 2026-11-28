import { attachFile, isRequired, labelFor } from '@/core/dom';
import type { ProfileKey } from '@/core/profile';
import { matchLabel } from '@/matcher';
import { fillFields } from '../fill';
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
  gender: 'eeo.gender',
  hispanic_ethnicity: 'eeo.hispanic',
  race: 'eeo.race',
  veteran_status: 'eeo.veteran',
  disability_status: 'eeo.disability',
};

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
    return fields;
  },

  fill(dom, profile, options) {
    return fillFields(this.scanFields(dom), profile, options);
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
