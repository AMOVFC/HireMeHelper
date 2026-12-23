/**
 * A starting point for a new tracking system. Copy this folder, rename it, and follow
 * CONTRIBUTING.md. It works as it is on forms that label their controls properly; most
 * systems then need a few changes, marked below. It is not registered, so it never runs.
 */
import { attachFile, isRequired, labelFor } from '@/core/dom';
import type { ProfileKey } from '@/core/profile';
import { matchLabel } from '@/matcher';
import { fillFields, isEmpty } from '../fill';
import { fillUntilItStays } from '../settle';
import type { Adapter, FieldKind, ScannedField } from '../types';

/** Fields the system always names the same way. Everything else is matched by its label. */
const FIXED_IDS: Record<string, ProfileKey> = {
  first_name: 'contact.firstName',
};

export const template: Adapter = {
  name: 'template',

  // Match the system's own host exactly, so look-alike domains aren't filled.
  detect(url) {
    return url.hostname === 'jobs.example.com';
  },

  // List every question, including ones the profile can't answer: they are outlined for the
  // user, matched to saved answers, or offered to AI drafting.
  scanFields(dom) {
    const fields: ScannedField[] = [];
    for (const el of dom.querySelectorAll<HTMLElement>('input, textarea')) {
      const kind = kindOf(el);
      if (!kind) continue;
      const label = labelFor(el);
      const key = FIXED_IDS[el.id] ?? matchLabel(label);
      fields.push({ element: el, kind, label, key, required: isRequired(el) });
    }
    // Radio questions: one field per group, whose element is the group's wrapper.
    // Consent boxes need `userOnly: true`; the extension must never tick them.
    return fields;
  },

  // fillFields never overwrites what the user typed. Never click Submit, Next or Save here.
  fill(dom, profile, options) {
    return fillUntilItStays(
      () => this.scanFields(dom),
      (fields) => fillFields(fields, profile, options),
      isEmpty,
      options?.settleMs,
    );
  },

  async attachResume(dom, file) {
    const input = dom.querySelector<HTMLInputElement>('input[type="file"][name="resume"]');
    return input ? attachFile(input, file) : false;
  },
};

function kindOf(el: HTMLElement): FieldKind | null {
  if (el instanceof HTMLTextAreaElement) return 'textarea';
  if (el.getAttribute('role') === 'combobox') return 'combobox';
  const type = (el as HTMLInputElement).type;
  return ['text', 'email', 'tel', 'url'].includes(type) ? 'text' : null;
}
