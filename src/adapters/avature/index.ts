import { bestOption, candidatesFor, savedAnswerFor, withFallbacks } from '@/core/answers';
import { setInputValue, waitFor } from '@/core/dom';
import type { Profile } from '@/core/profile';
import { parseDate } from '@/core/dates';
import { matchLabel, normalize } from '@/matcher';
import type { Adapter, FieldKind, FillOptions, FillResult, ScannedField } from '../types';
import { selectRadio, setText } from '../widgets';

/**
 * Avature (<company>.avature.net), e.g. Intuit's "Register" page. Server-rendered: each
 * field is a .fieldSpec block with a <label for>, real <select>s, radio groups whose question
 * sits in a description, month inputs, and select2 search boxes for long lists (schools).
 * Some fields start hidden and appear after an earlier answer, so the page is re-scanned
 * after each one. Repeatable sections (education, work) use ids <section>-<field>-<n>;
 * "-sample" ids are hidden templates. Markup from a page the user saved, 2026-11-28.
 */

const CONSENT = /terms|agree|consent|acknowledge|certify|attest|privacy (policy|statement|notice)/i;
const OPT_IN = /sms|text message|opt.?in|newsletter|job alert|talent community|marketing/i;
const PLACEHOLDER = /^\s*(select|choose)\b|^\s*$/i;

type EntryKind = 'work' | 'education';

interface AvatureField extends ScannedField {
  id: string;
  container: HTMLElement;
  entry: number | null;
  entryKind: EntryKind | null;
  /** Passwords and consents: the user's to fill. Outlined when required. */
  userOnly: boolean;
}

export const avature: Adapter = {
  name: 'avature',

  detect(url) {
    return /(^|\.)avature\.net$/.test(url.hostname);
  },

  scanFields(dom) {
    return scan(dom);
  },

  fill(dom, profile, options) {
    return fillForm(dom, profile, options);
  },

  async attachResume() {
    return false; // Avature's Register page has no resume upload; later pages may.
  },
};

// ---------------------------------------------------------------------------- scanning

function scan(dom: Document): AvatureField[] {
  const fields: AvatureField[] = [];
  const containers = dom.querySelectorAll<HTMLElement>('.fieldSpec');
  const sectionKinds = new Map<string, EntryKind>();

  for (const container of containers) {
    // Skip hidden fields, sample templates, and the outer blocks that wrap a repeatable
    // section (they hold the other fields).
    if (container.closest('[hidden]') || /sample/.test(container.id)) continue;
    if (container.querySelector('.fieldSpec')) continue;
    const control = controlOf(container);
    if (!control) continue;
    const id = control.id;
    const label = labelOf(container, id);
    const description = dom.getElementById(`${id}-description`)?.textContent ?? '';
    if (OPT_IN.test(label) || OPT_IN.test(description)) continue;

    const entryMatch = /^(\d+)-\d+-(\d+)$/.exec(id);
    let entry: number | null = null;
    let entryKind: EntryKind | null = null;
    if (entryMatch) {
      entry = Number(entryMatch[2]);
      const section = entryMatch[1]!;
      const kind = entryKindOf(label) ?? sectionKinds.get(section) ?? null;
      if (kind) sectionKinds.set(section, kind);
      entryKind = kind;
    }

    const isPassword = (control.element as HTMLInputElement).type === 'password';
    const isConsent =
      control.kind === 'checkbox' &&
      (CONSENT.test(label) || CONSENT.test(container.textContent ?? ''));
    fields.push({
      id,
      container,
      entry,
      entryKind,
      element: control.element,
      kind: control.kind,
      label,
      required:
        container.classList.contains('isRequired') ||
        control.element.hasAttribute('required') ||
        control.element.getAttribute('aria-required') === 'true',
      userOnly: isPassword || isConsent,
      key: entry === null ? matchLabel(label) : null,
      noDraft: entry !== null,
    });
  }
  return fields;
}

function controlOf(
  container: HTMLElement,
): { id: string; kind: FieldKind; element: HTMLElement } | null {
  const group = container.querySelector<HTMLElement>('[role="radiogroup"]');
  if (group) return { id: group.id, kind: 'radio', element: container };
  const select = container.querySelector<HTMLSelectElement>('select');
  if (select) {
    const searched = select.classList.contains('AutoCompleteField') || select.multiple;
    return { id: select.id, kind: searched ? 'prompt' : 'dropdown', element: select };
  }
  const input = container.querySelector<HTMLInputElement | HTMLTextAreaElement>(
    'textarea, input:not([type="hidden"]):not([type="search"])',
  );
  if (!input) return null;
  const type = (input as HTMLInputElement).type;
  const kind: FieldKind =
    input instanceof HTMLTextAreaElement
      ? 'textarea'
      : type === 'checkbox'
        ? 'checkbox'
        : type === 'month' || type === 'date'
          ? 'date'
          : 'text';
  return { id: input.id, kind, element: input };
}

function labelOf(container: HTMLElement, id: string): string {
  const doc = container.ownerDocument;
  const label = doc.querySelector(`label[for="${id}"]`) ?? container.querySelector('legend');
  let text = '';
  if (label) {
    const clone = label.cloneNode(true) as HTMLElement;
    clone
      .querySelectorAll('.screenReaderVisibility, .labelRequiredIcon')
      .forEach((e) => e.remove());
    text = clone.textContent ?? '';
  }
  text = text.replace(/\*/g, '').replace(/\s+/g, ' ').trim();
  // Radio questions often keep their wording in the description, not the legend.
  if (!text)
    text = (doc.getElementById(`${id}-description`)?.textContent ?? '').replace(/\*/g, '').trim();
  return text;
}

function entryKindOf(label: string): EntryKind | null {
  const n = normalize(label);
  if (/employer|position title|job title|current position|company/.test(n)) return 'work';
  if (/degree|university|school|graduat|major|field of study/.test(n)) return 'education';
  return null;
}

// ----------------------------------------------------------------------------- answers

type Answer = string[] | { month: string };

function answersFor(f: AvatureField, profile: Profile): Answer {
  const n = normalize(f.label);
  if (f.entryKind === 'work' && f.entry !== null) {
    const w = profile.work[f.entry];
    if (!w) return [];
    const current = !w.end.trim() || /present|current|now/i.test(w.end);
    if (/employer|company/.test(n)) return [w.company];
    if (/title|position$/.test(n) && !/current/.test(n)) return [w.title];
    if (/current position|currently work/.test(n)) return [current ? 'Yes' : 'No'];
    if (/start/.test(n)) return month(w.start);
    if (/end/.test(n)) return current ? [] : month(w.end);
    return [];
  }
  if (f.entryKind === 'education' && f.entry !== null) {
    const e = profile.education[f.entry];
    if (!e) return [];
    const grad = parseDate(e.gradYear);
    const now = new Date();
    const graduated =
      !!grad &&
      (grad.year < now.getFullYear() ||
        (grad.year === now.getFullYear() && (grad.month ?? 6) <= now.getMonth() + 1));
    if (/degree/.test(n) && !/pursuing/.test(n))
      return withFallbacks(e.degree, profile.fallbacks['education.degree']);
    if (/university|school|college/.test(n))
      return withFallbacks(e.school, profile.fallbacks['education.school']);
    if (/major|field of study|discipline/.test(n))
      return withFallbacks(e.major, profile.fallbacks['education.major']);
    if (/did you graduate/.test(n)) return grad ? [graduated ? 'Yes' : 'No'] : [];
    if (/actively pursuing|currently pursuing|still enrolled/.test(n))
      return grad ? [graduated ? 'No' : 'Yes'] : [];
    if (/graduat/.test(n)) return month(e.gradYear);
    if (/gpa|grade/.test(n)) return e.gpa ? [e.gpa] : [];
    return [];
  }
  const fromProfile = f.key ? candidatesFor(f.key, profile, f.label) : [];
  if (fromProfile.length) return fromProfile;
  const saved = savedAnswerFor(f.label, profile);
  return saved ? [saved] : [];
}

function month(text: string | undefined): Answer {
  const d = parseDate(text);
  return d?.month ? { month: `${d.year}-${String(d.month).padStart(2, '0')}` } : [];
}

// ----------------------------------------------------------------------------- filling

function hasValue(f: AvatureField): boolean {
  const el = f.element;
  if (f.kind === 'radio') return !!f.container.querySelector('input[type="radio"]:checked');
  if (f.kind === 'checkbox') return (el as HTMLInputElement).checked;
  if (el instanceof HTMLSelectElement) {
    if (el.multiple) return el.selectedOptions.length > 0;
    return el.value !== '' && !PLACEHOLDER.test(el.selectedOptions[0]?.textContent ?? '');
  }
  return (el as HTMLInputElement).value.trim() !== '';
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
 * select2 search box (schools, areas of interest): the options come from the server, so
 * open the box, type, and pick from the results. Falls back to the native <select> when its
 * options are already on the page.
 */
async function selectSearch(select: HTMLSelectElement, answers: string[], timeoutMs: number) {
  if (selectNative(select, answers)) return true;
  const doc = select.ownerDocument;
  const opener = select.parentElement?.querySelector<HTMLElement>('.select2-selection');
  if (!opener) return false;
  const mouse = (el: Element, type: string) =>
    el.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, button: 0 }));

  for (const answer of answers) {
    mouse(opener, 'mousedown');
    mouse(opener, 'mouseup');
    const search = await waitFor(
      () =>
        doc.querySelector<HTMLInputElement>('.select2-container--open .select2-search__field') ??
        select.parentElement?.querySelector<HTMLInputElement>('.select2-search__field') ??
        null,
      Math.min(timeoutMs, 1000),
    );
    if (!search) return false;
    search.focus();
    setInputValue(search, answer);
    search.dispatchEvent(new KeyboardEvent('keyup', { key: answer.slice(-1), bubbles: true }));
    const results = await waitFor(() => {
      const found = [
        ...doc.querySelectorAll<HTMLElement>('.select2-results__option[role="option"]'),
      ].filter(
        (o) =>
          !o.classList.contains('loading-results') &&
          !o.classList.contains('select2-results__message'),
      );
      return found.length ? found : null;
    }, timeoutMs);
    if (!results) continue;
    const pick =
      results[
        bestOption(
          answer,
          results.map((r) => r.textContent ?? ''),
        )
      ];
    if (!pick) continue;
    mouse(pick, 'mouseup');
    mouse(pick, 'click');
    if (await waitFor(() => select.value !== '' || select.selectedOptions.length > 0, 500))
      return true;
  }
  return false;
}

async function fillOne(f: AvatureField, answer: Answer, timeoutMs: number): Promise<boolean> {
  if (!Array.isArray(answer)) {
    setText(f.element as HTMLInputElement, answer.month);
    return true;
  }
  if (answer.length === 0) return false;
  switch (f.kind) {
    case 'radio':
      return selectRadio(f.container, answer);
    case 'dropdown':
      return selectNative(f.element as HTMLSelectElement, answer);
    case 'prompt':
      return selectSearch(f.element as HTMLSelectElement, answer, timeoutMs);
    case 'checkbox':
      if (/^(yes|true)$/i.test(answer[0]!)) (f.element as HTMLInputElement).click();
      return true;
    case 'date':
      return false; // dates come as { month }
    default:
      setText(f.element as HTMLInputElement, answer[0]!);
      return true;
  }
}

async function fillForm(
  dom: Document,
  profile: Profile,
  { comboboxTimeoutMs = 3000 }: FillOptions = {},
): Promise<FillResult> {
  const attempted = new Set<string>();
  const done = new Set<string>();
  const noAnswer: string[] = [];

  // Answers can reveal more fields (a degree shows the school box), so re-scan after each.
  for (let guard = 0; guard < 200; guard++) {
    const f = scan(dom).find((x) => !attempted.has(x.id));
    if (!f) break;
    attempted.add(f.id);
    if (f.userOnly) continue;
    if (hasValue(f)) {
      done.add(f.id);
      continue;
    }
    const answer = answersFor(f, profile);
    if (Array.isArray(answer) && answer.length === 0) {
      if (f.key || (f.entry !== null && f.required)) {
        noAnswer.push(
          f.entry !== null ? `${f.label} (${f.entryKind ?? 'entry'} ${f.entry + 1})` : f.label,
        );
      }
      continue;
    }
    if (await fillOne(f, answer, comboboxTimeoutMs)) done.add(f.id);
  }

  let filled = 0;
  const unfilled: ScannedField[] = [];
  for (const f of scan(dom)) {
    if (done.has(f.id) || (!f.userOnly && hasValue(f))) filled++;
    else if (f.required && !hasValue(f)) unfilled.push(f);
  }
  return { filled, unfilled, noAnswer };
}
