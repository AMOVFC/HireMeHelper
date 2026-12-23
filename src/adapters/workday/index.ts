import { candidatesFor, hasPreferredName, savedAnswerFor, withFallbacks } from '@/core/answers';
import { attachFile, waitFor } from '@/core/dom';
import type { Profile, ProfileKey } from '@/core/profile';
import { parseDate, type DateParts } from '@/core/dates';
import { matchLabel } from '@/matcher';
import type { Adapter, FieldKind, FillOptions, FillResult, ScannedField } from '../types';
import {
  dateHasValue,
  dropdownHasValue,
  promptChips,
  selectDropdown,
  selectPrompt,
  selectRadio,
  setCheckbox,
  setDate,
  setText,
} from '../widgets';

/**
 * Workday's apply flow is one step per page (My Information, My Experience, Application
 * Questions, Voluntary Disclosures, Self Identify, Review). The user clicks Fill on each
 * step, reviews, and presses Save and Continue themselves.
 */

/** Field ids (`data-fkit-id`, entry numbers removed) to profile keys. */
const FIXED_IDS: Record<string, ProfileKey> = {
  'source--source': 'misc.howDidYouHear',
  'previousWorker--candidateIsPreviousWorker': 'misc.previouslyWorkedHere',
  candidateIsPreviousWorker: 'misc.previouslyWorkedHere',
  'country--country': 'contact.country',
  'name--legalName--firstName': 'legalName.first',
  'name--legalName--middleName': 'legalName.middle',
  'name--legalName--lastName': 'legalName.last',
  'name--preferredName--firstName': 'contact.firstName',
  'name--preferredName--middleName': 'legalName.middle',
  'name--preferredName--lastName': 'contact.lastName',
  'address--addressLine1': 'contact.addressLine1',
  'address--city': 'contact.city',
  'address--countryRegion': 'contact.state',
  'address--postalCode': 'contact.postalCode',
  'phoneNumber--phoneType': 'contact.phoneType',
  'phoneNumber--countryPhoneCode': 'contact.country',
  'phoneNumber--phoneNumber': 'contact.phone',
  'socialNetworkAccounts--linkedInAccount': 'contact.linkedin',
};

/** Self-identification fields, matched by the end of their id (the prefix varies). */
const EEO_SUFFIXES: Array<[RegExp, ProfileKey]> = [
  [/--gender$/, 'eeo.gender'],
  [/--hispanicOrLatino$/, 'eeo.hispanic'],
  [/--ethnicity$/, 'eeo.race'],
  [/--veteranStatus$/, 'eeo.veteran'],
  [/--disabilityStatus$/, 'eeo.disability'],
];

/** Fields left alone: optional extras, and opt-ins the user decides on. */
const SKIP_IDS = new Set([
  'name--legalName--firstNameLocal',
  'name--legalName--lastNameLocal',
  'address--addressLine2',
  'phoneNumber--extension',
  'phone-sms-opt-in',
  'selfIdentifiedDisabilityData--employeeId',
  'workExperience--location',
]);

/** Consent and agreement boxes: never ticked for the user, only outlined if required. */
const CONSENT = /terms|agree|consent|acknowledge|certify|attest|confirm the statement/i;
/** Marketing and messaging opt-ins: never ticked. */
const OPT_IN = /sms|text message|opt.?in|newsletter|job alert|talent community|marketing/i;

const ENTRY_PREFIX = /^(workExperience|education|websites|languages|certifications)-(\d+)--/;

interface WdField extends ScannedField {
  wrapper: HTMLElement;
  /** Field id with the entry number removed, e.g. `workExperience--jobTitle`. */
  id: string;
  /** Which work or education entry this field belongs to (0-based), or null. */
  entry: number | null;
  consent: boolean;
}

type Plan =
  | { kind: 'values'; values: string[] }
  | { kind: 'bool'; value: boolean }
  | { kind: 'date'; date: DateParts };

export const workday: Adapter = {
  name: 'workday',
  multiStep: true,

  detect(url) {
    return /(^|\.)myworkday(jobs|site)\.com$/.test(url.hostname);
  },

  scanFields(dom) {
    return scan(dom);
  },

  describePage(dom) {
    const active = dom.querySelector('[data-automation-id="progressBarActiveStep"]');
    const text = active?.textContent?.trim();
    if (text) return text.replace(/^current step \d+ of \d+\s*/i, '');
    const page = dom.querySelector('[data-automation-id^="applyFlow"][data-automation-id$="Page"]');
    const id = page?.getAttribute('data-automation-id') ?? '';
    const names: Record<string, string> = {
      applyFlowMyInfoPage: 'My Information',
      applyFlowMyExpPage: 'My Experience',
      applyFlowPrimaryQuestionsPage: 'Application Questions',
      applyFlowSecondaryQuestionsPage: 'Application Questions',
      applyFlowVoluntaryDisclosuresPage: 'Voluntary Disclosures',
      applyFlowSelfIdentificationPage: 'Self Identify',
      applyFlowReviewPage: 'Review',
    };
    return names[id] ?? null;
  },

  async fill(dom, profile, options) {
    return fillPage(dom, profile, options);
  },

  async attachResume(dom, file) {
    const section = findSection(dom, /^resume/i) ?? dom;
    const input = section.querySelector<HTMLInputElement>(
      'input[data-automation-id="file-upload-input-ref"]',
    );
    if (!input) return false;
    const zone = input.closest('[data-automation-id^="formField-"]') ?? section;
    const uploaded = () =>
      zone.querySelector(
        '[data-automation-id="file-upload-successful"], [data-automation-id="delete-file"]',
      );
    if (uploaded()) return true; // a resume is already on this application
    if (!attachFile(input, file)) return false;
    await waitFor(uploaded, 5000);
    return true;
  },
};

// ---------------------------------------------------------------------------- scanning

function scan(dom: Document): WdField[] {
  const wrappers = [...dom.querySelectorAll<HTMLElement>('[data-automation-id^="formField-"]')]
    // Only the innermost wrappers: some fields nest inside a group wrapper.
    .filter((w) => !w.querySelector('[data-automation-id^="formField-"]'));

  const entryOrder = new Map<string, number>();
  const fields: WdField[] = [];
  for (const wrapper of wrappers) {
    const rawId =
      wrapper.getAttribute('data-fkit-id') ??
      wrapper.getAttribute('data-automation-id')!.replace(/^formField-/, '');
    const m = ENTRY_PREFIX.exec(rawId);
    let entry: number | null = null;
    if (m) {
      const key = `${m[1]}-${m[2]}`;
      const sameKind = [...entryOrder.keys()].filter((k) => k.startsWith(`${m[1]}-`)).length;
      if (!entryOrder.has(key)) entryOrder.set(key, sameKind);
      entry = entryOrder.get(key)!;
    }
    const id = m ? rawId.replace(ENTRY_PREFIX, '$1--') : rawId;
    if (SKIP_IDS.has(id)) continue;

    const control = controlOf(wrapper);
    if (!control) continue;
    const label = labelOf(wrapper, control.element);
    if (OPT_IN.test(label) || OPT_IN.test(id)) continue;

    const consent =
      control.kind === 'checkbox' && (/termsAndConditions/i.test(id) || CONSENT.test(label));
    const required =
      /\*\s*$/.test(rawLabel(wrapper, control.element)) ||
      control.element.getAttribute('aria-required') === 'true' ||
      !!wrapper.querySelector('[aria-required="true"], [required]');

    fields.push({
      wrapper,
      id,
      entry,
      consent,
      element: control.element,
      kind: control.kind,
      label,
      required,
      key: keyFor(id, label),
      noDraft: entry !== null,
    });
  }
  return fields;
}

function controlOf(wrapper: HTMLElement): { kind: FieldKind; element: HTMLElement } | null {
  const q = <T extends HTMLElement>(s: string) => wrapper.querySelector<T>(s);
  const file = q<HTMLInputElement>('input[type="file"]');
  if (file) return { kind: 'file', element: file };
  const dropdown = q('button[aria-haspopup="listbox"]');
  if (dropdown) return { kind: 'dropdown', element: dropdown };
  const prompt =
    q<HTMLInputElement>('input[data-uxi-widget-type="selectinput"]') ??
    q('[data-automation-id="multiSelectContainer"]')?.querySelector<HTMLInputElement>('input') ??
    null;
  if (prompt) return { kind: 'prompt', element: prompt };
  if (q('input[data-automation-id$="dateSectionYear-input"]'))
    return { kind: 'date', element: wrapper };
  const radios = wrapper.querySelectorAll('input[type="radio"]').length;
  const boxes = wrapper.querySelectorAll('input[type="checkbox"]').length;
  if (radios > 0 || boxes > 1) return { kind: 'radio', element: wrapper };
  const box = q<HTMLInputElement>('input[type="checkbox"]');
  if (box) return { kind: 'checkbox', element: box };
  const area = q<HTMLTextAreaElement>('textarea');
  if (area) return { kind: 'textarea', element: area };
  const text = q<HTMLInputElement>(
    'input:not([type]), input[type="text"], input[type="email"], input[type="tel"], input[type="number"], input[type="url"]',
  );
  if (text) return { kind: 'text', element: text };
  return null;
}

function rawLabel(wrapper: HTMLElement, control: HTMLElement): string {
  const legend = wrapper.querySelector('legend');
  if (legend?.textContent?.trim()) return legend.textContent;
  const forControl = control.id
    ? wrapper.ownerDocument.querySelector(`label[for="${control.id}"]`)
    : null;
  const any = forControl ?? wrapper.querySelector('label');
  return any?.textContent ?? control.getAttribute('aria-label') ?? '';
}

function labelOf(wrapper: HTMLElement, control: HTMLElement): string {
  return rawLabel(wrapper, control)
    .replace(/\*\s*$/, '')
    .trim();
}

function keyFor(id: string, label: string): ProfileKey | null {
  const fixed = FIXED_IDS[id];
  if (fixed) return fixed;
  for (const [re, key] of EEO_SUFFIXES) if (re.test(id)) return key;
  if (id.startsWith('workExperience--') || id.startsWith('education--')) return null;
  if (id.startsWith('selfIdentifiedDisabilityData--')) return null;
  return matchLabel(label);
}

// ----------------------------------------------------------------------------- answers

function planFor(f: WdField, profile: Profile): Plan | null {
  const values = (v: string[] | string | null | undefined): Plan | null => {
    const list = (Array.isArray(v) ? v : v ? [v] : []).filter((s) => s.trim());
    return list.length ? { kind: 'values', values: list } : null;
  };
  const date = (d: DateParts | null): Plan | null => (d ? { kind: 'date', date: d } : null);

  if (f.id.startsWith('workExperience--') && f.entry !== null) {
    const w = profile.work[f.entry];
    if (!w) return null;
    const current = !w.end.trim() || /present|current|now/i.test(w.end);
    switch (f.id) {
      case 'workExperience--jobTitle':
        return values(w.title);
      case 'workExperience--companyName':
        return values(w.company);
      case 'workExperience--currentlyWorkHere':
        return current ? { kind: 'bool', value: true } : null;
      case 'workExperience--startDate':
        return date(parseDate(w.start));
      case 'workExperience--endDate':
        return current ? null : date(parseDate(w.end));
      case 'workExperience--roleDescription':
        return values(w.summary);
    }
    return null;
  }

  if (f.id.startsWith('education--') && f.entry !== null) {
    const e = profile.education[f.entry];
    if (!e) return null;
    switch (f.id) {
      case 'education--schoolName':
      case 'education--school':
        return values(withFallbacks(e.school, profile.fallbacks['education.school']));
      case 'education--degree':
        return values(withFallbacks(e.degree, profile.fallbacks['education.degree']));
      case 'education--fieldOfStudy':
        return values(withFallbacks(e.major, profile.fallbacks['education.major']));
      case 'education--gradeAverage':
        return values(e.gpa);
      case 'education--firstYearAttended':
        return date(parseDate(e.start));
      case 'education--lastYearAttended':
        return date(parseDate(e.gradYear));
    }
    return null;
  }

  if (f.id === 'selfIdentifiedDisabilityData--name') {
    return values(candidatesFor('name.legalFull', profile));
  }
  if (f.id === 'name--preferredCheck') {
    // Ticking it shows the preferred-name fields, filled on the next pass.
    return hasPreferredName(profile) ? { kind: 'bool', value: true } : null;
  }
  if (f.id === 'selfIdentifiedDisabilityData--dateSignedOn') {
    const now = new Date();
    return date({ year: now.getFullYear(), month: now.getMonth() + 1, day: now.getDate() });
  }

  if (f.key === 'contact.phone') {
    // Workday shows the country code in its own field, so the number goes in without it.
    const digits = profile.contact.phone.replace(/\D/g, '');
    return values(digits.length === 11 && digits.startsWith('1') ? digits.slice(1) : digits);
  }

  const fromProfile = f.key ? candidatesFor(f.key, profile, f.label) : [];
  if (fromProfile.length) return values(fromProfile);
  return values(savedAnswerFor(f.label, profile));
}

// ----------------------------------------------------------------------------- filling

function hasValue(f: WdField): boolean {
  switch (f.kind) {
    case 'text':
    case 'textarea':
      return (f.element as HTMLInputElement).value.trim() !== '';
    case 'dropdown':
      return dropdownHasValue(f.element);
    case 'prompt':
      return promptChips(f.wrapper).length > 0;
    case 'radio':
      return !!f.wrapper.querySelector('input:checked');
    case 'checkbox':
      return (f.element as HTMLInputElement).checked;
    case 'date':
      return dateHasValue(f.wrapper);
    default:
      return false;
  }
}

async function fillOne(f: WdField, plan: Plan, timeoutMs: number): Promise<boolean> {
  const opts = { timeoutMs };
  const list =
    plan.kind === 'values' ? plan.values : plan.kind === 'bool' ? [plan.value ? 'Yes' : 'No'] : [];
  switch (f.kind) {
    case 'text':
    case 'textarea':
      if (plan.kind === 'date' || !list[0]) return false;
      setText(f.element as HTMLInputElement, list[0]);
      return true;
    case 'dropdown':
      return selectDropdown(f.element, list, opts);
    case 'prompt':
      return selectPrompt(f.wrapper, f.element as HTMLInputElement, list, opts);
    case 'radio':
      return selectRadio(f.wrapper, list);
    case 'checkbox': {
      const yes = plan.kind === 'bool' ? plan.value : /^(yes|true)$/i.test(list[0] ?? '');
      if (!yes) return true; // unchecked is already the answer
      setCheckbox(f.element as HTMLInputElement, true);
      return true;
    }
    case 'date':
      return plan.kind === 'date' ? setDate(f.wrapper, plan.date) : false;
    default:
      return false;
  }
}

async function fillPage(
  dom: Document,
  profile: Profile,
  { comboboxTimeoutMs = 2500 }: FillOptions = {},
): Promise<FillResult> {
  await ensureEntries(dom, /^Work-(Experience|History)/i, profile.work.length, comboboxTimeoutMs);
  await ensureEntries(dom, /^Education/i, profile.education.length, comboboxTimeoutMs);

  const attempted = new Set<string>();
  const ok = new Set<string>();
  const noAnswer: string[] = [];
  const uid = (f: WdField) => `${f.id}#${f.entry ?? ''}`;

  // Re-scan after each field: picking a country redraws the address fields, and
  // dropdowns can re-render the page section they live in.
  for (let guard = 0; guard < 200; guard++) {
    const fields = scan(dom);
    // The country comes first, since it decides which address fields exist.
    fields.sort(
      (a, b) => Number(b.id === 'country--country') - Number(a.id === 'country--country'),
    );
    const f = fields.find((x) => !attempted.has(uid(x)));
    if (!f) break;
    attempted.add(uid(f));

    if (f.kind === 'file' || f.consent) continue;
    if (hasValue(f)) {
      ok.add(uid(f));
      continue;
    }
    const plan = planFor(f, profile);
    if (!plan && f.key) noAnswer.push(f.label);
    // Work and education fields the matching profile entry leaves empty, e.g. "From (work 3)".
    else if (!plan && f.entry !== null && f.required) {
      const kind = f.id.startsWith('education--') ? 'education' : 'work';
      noAnswer.push(`${f.label} (${kind} ${f.entry + 1})`);
    }
    if (plan) {
      if (await fillOne(f, plan, comboboxTimeoutMs)) ok.add(uid(f));
      else if (plan.kind === 'date' && f.entry !== null) {
        // Usually a year where the form wants month and year (MM/YYYY).
        const kind = f.id.startsWith('education--') ? 'education' : 'work';
        noAnswer.push(`${f.label} (${kind} ${f.entry + 1}: needs month and year, like 2024-06)`);
      }
    }
  }

  const final = scan(dom);
  let filled = 0;
  const unfilled: ScannedField[] = [];
  for (const f of final) {
    if (f.kind === 'file') continue;
    const done = ok.has(uid(f)) || hasValue(f);
    if (done) filled++;
    else if (f.required) unfilled.push(f.kind === 'radio' || f.kind === 'date' ? f : { ...f });
  }
  return { filled, unfilled, noAnswer };
}

// ------------------------------------------------------------------- My Experience lists

function findSection(dom: Document, name: RegExp): HTMLElement | null {
  return (
    [...dom.querySelectorAll<HTMLElement>('div[role="group"][aria-labelledby]')].find((g) =>
      name.test(g.getAttribute('aria-labelledby') ?? ''),
    ) ?? null
  );
}

function entryCount(section: HTMLElement): number {
  return section.querySelectorAll('[role="group"][aria-labelledby$="-panel"]').length;
}

/** Clicks Add until the section has as many entries as the profile (it never deletes). */
async function ensureEntries(dom: Document, name: RegExp, wanted: number, timeoutMs: number) {
  for (let tries = 0; tries < wanted + 2; tries++) {
    const section = findSection(dom, name);
    if (!section) return;
    const have = entryCount(section);
    if (have >= wanted) return;
    const add = section.querySelector<HTMLElement>('button[data-automation-id="add-button"]');
    if (!add) return;
    add.click();
    await waitFor(() => {
      const s = findSection(dom, name);
      return s && entryCount(s) > have;
    }, timeoutMs);
  }
}
